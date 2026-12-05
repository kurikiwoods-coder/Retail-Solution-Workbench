import hashlib
import math
import ntpath
import os
import re
import shutil
import stat
import struct
import unicodedata
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path, PurePosixPath, PureWindowsPath
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo


_MIB = 1024 * 1024
_CHUNK_BYTES = 128 * 1024
_END_RECORD = struct.Struct("<4s4H2IH")
_CENTRAL_HEADER_BYTES = 46
_CENTRAL_LENGTHS = struct.Struct("<3H")
_MAX_CENTRAL_BYTES = 4 * _MIB
_MAX_PATH_BYTES = 1024
_DOS_VOLUME_LABEL = 0x08
_INVALID_COMPONENT = re.compile(r'[:\\*?"<>|\x00-\x1f]')
WINDOWS_EXTENDED_PATH_UNITS = 32766
_WINDOWS_DEVICE_PREFIX = "\\\\?\\"


def _require(condition, message):
    if not condition:
        raise ValueError(message)


@dataclass(frozen=True)
class ZipLimits:
    max_archive_bytes: int = 128 * _MIB
    max_entries: int = 4096
    max_file_bytes: int = 64 * _MIB
    max_total_bytes: int = 256 * _MIB
    max_ratio: float = 100

    def __post_init__(self):
        for name in ("max_archive_bytes", "max_entries", "max_file_bytes", "max_total_bytes"):
            value = getattr(self, name)
            _require(type(value) is int and value > 0, f"{name} must be a positive integer")
        ratio = self.max_ratio
        _require(type(ratio) in {int, float} and ratio > 0 and ratio < math.inf, "max_ratio must be positive and finite")


def safe_name(name: str) -> PurePosixPath:
    path = PurePosixPath(name)
    reserved = getattr(ntpath, "isreserved", lambda part: PureWindowsPath(part).is_reserved())
    _require(
        not path.is_absolute() and 0 < len(path.parts) <= 32 and path.as_posix() == name
        and len(name.encode("utf-8")) <= _MAX_PATH_BYTES
        and all(part != ".." and len(part.encode("utf-8")) <= 255 and not _INVALID_COMPONENT.search(part)
                and not part.endswith((".", " ")) and not reserved(part) for part in path.parts),
        f"Unsupported archive path {name!r}",
    )
    return path


def _central_layout(stream, size):
    tail_bytes = min(size, _END_RECORD.size + 65535)
    stream.seek(size - tail_bytes)
    tail = stream.read(tail_bytes)
    position = len(tail)
    while (position := tail.rfind(b"PK\x05\x06", 0, position)) >= 0:
        if position + _END_RECORD.size <= len(tail):
            _, disk, central_disk, disk_count, count, central_bytes, central_offset, comment_bytes = (
                _END_RECORD.unpack_from(tail, position)
            )
            if position + _END_RECORD.size + comment_bytes == len(tail):
                _require(disk == central_disk == 0 and disk_count == count and count != 65535,
                         "Unsupported split or ZIP64 archive")
                _require(central_offset + central_bytes == size - tail_bytes + position,
                         "Invalid ZIP central directory bounds")
                return count, central_offset, central_bytes
    raise ValueError("ZIP end record is missing or invalid")


def _check_central_directory(stream, size, limits):
    _require(size <= limits.max_archive_bytes, "ZIP input exceeds the archive byte limit")
    count, offset, directory_bytes = _central_layout(stream, size)
    _require(count <= limits.max_entries, "ZIP entry count exceeds the limit")
    _require(count * _CENTRAL_HEADER_BYTES <= directory_bytes <= _MAX_CENTRAL_BYTES,
             "ZIP central directory metadata exceeds the limit or is invalid")
    directory_end = offset + directory_bytes
    stream.seek(offset)
    for _ in range(count):
        _require(stream.tell() + _CENTRAL_HEADER_BYTES <= directory_end, "ZIP entry header exceeds central bounds")
        header = stream.read(_CENTRAL_HEADER_BYTES)
        _require(len(header) == _CENTRAL_HEADER_BYTES and header.startswith(b"PK\x01\x02"),
                 "Invalid ZIP central directory entry")
        name_bytes, extra_bytes, comment_bytes = _CENTRAL_LENGTHS.unpack_from(header, 28)
        next_offset = stream.tell() + name_bytes + extra_bytes + comment_bytes
        _require(0 < name_bytes <= _MAX_PATH_BYTES + 1 and next_offset <= directory_end,
                 "ZIP entry metadata exceeds the limit or is invalid")
        stream.seek(next_offset)
    _require(stream.tell() == directory_end, "ZIP central directory entry count does not match")
    return count


def _check_member(item, is_directory, limits):
    file_type = stat.S_IFMT(item.external_attr >> 16)
    expected_type = stat.S_IFDIR if is_directory else stat.S_IFREG
    special_attributes = _DOS_VOLUME_LABEL | stat.FILE_ATTRIBUTE_REPARSE_POINT
    _require(file_type in {0, expected_type} and not item.external_attr & special_attributes
             and (is_directory or not item.external_attr & stat.FILE_ATTRIBUTE_DIRECTORY),
             f"Unsupported archive entry type {item.filename!r}")
    _require(item.compress_type in {ZIP_STORED, ZIP_DEFLATED} and not item.flag_bits & 0x2061,
             f"Unsupported compression or flags for {item.filename!r}")
    _require(0 <= item.file_size <= limits.max_file_bytes and item.compress_size >= 0,
             f"ZIP member exceeds the file byte limit or has an invalid size {item.filename!r}")
    _require(not is_directory or item.file_size == 0, f"ZIP directory has data {item.filename!r}")
    _require(item.file_size == 0 or item.compress_size > 0 and item.file_size / item.compress_size <= limits.max_ratio,
             f"ZIP member exceeds the compression ratio limit {item.filename!r}")


def _plan_members(members: list[ZipInfo], limits: ZipLimits) -> tuple[dict[PurePosixPath, ZipInfo], int]:
    _require(len(members) <= limits.max_entries, "ZIP entry count exceeds the limit")
    entries = {}
    namespace = {}
    total_bytes = 0
    compressed_bytes = 0
    for item in members:
        _require(item.orig_filename == item.filename, "ZIP entry has a noncanonical name")
        is_directory = item.is_dir()
        path = safe_name(item.filename.removesuffix("/") if is_directory else item.filename)
        _check_member(item, is_directory, limits)
        _require(path not in entries, f"ZIP contains duplicate path {path}")
        entries[path] = item
        folded = tuple(unicodedata.normalize("NFC", part).casefold() for part in path.parts)
        for depth in range(1, len(path.parts) + 1):
            identity = (path.parts[:depth], depth < len(path.parts) or is_directory)
            _require(namespace.setdefault(folded[:depth], identity) == identity,
                     f"ZIP path conflicts with another entry {path}")
        total_bytes += item.file_size
        compressed_bytes += item.compress_size
        _require(total_bytes <= limits.max_total_bytes, "ZIP exceeds the total expanded byte limit")
    _require(total_bytes <= limits.max_ratio * compressed_bytes, "ZIP exceeds the total compression ratio limit")
    return entries, total_bytes


@contextmanager
def _planned_stream(stream, size, limits):
    count = _check_central_directory(stream, size, limits)
    with ZipFile(stream) as archive:
        members = archive.infolist()
        _require(len(members) == count, "ZIP entry count does not match the central directory")
        entries, total_bytes = _plan_members(members, limits)
        yield archive, entries, total_bytes


@contextmanager
def _open_planned(path, limits):
    with path.open("rb") as stream:
        with _planned_stream(stream, os.fstat(stream.fileno()).st_size, limits) as planned:
            yield planned


def windows_io_path(path):
    if os.name != "nt":
        return path
    path = Path(os.path.abspath(path))
    name = str(path)
    if name.startswith(_WINDOWS_DEVICE_PREFIX):
        return path
    _require(path.is_absolute() and not name.startswith("\\\\.\\"),
             f"Windows restoration requires an absolute drive or UNC path: {path}")
    if name.startswith("\\\\"):
        return Path(_WINDOWS_DEVICE_PREFIX + "UNC\\" + name[2:])
    return Path(_WINDOWS_DEVICE_PREFIX + name)


def standard_path(path):
    if os.name != "nt":
        return path
    name = str(path)
    unc_prefix = _WINDOWS_DEVICE_PREFIX + "UNC\\"
    if name.startswith(unc_prefix):
        return Path("\\\\" + name[len(unc_prefix):])
    if name.startswith(_WINDOWS_DEVICE_PREFIX):
        return Path(name[len(_WINDOWS_DEVICE_PREFIX):])
    return path


def validate_windows_path(path, limit, kind="destination"):
    units = len(str(path).encode("utf-16-le", errors="surrogatepass")) // 2
    _require(units <= limit,
             f"Windows {kind} path requires {units} UTF-16 units (limit {limit}): {path}. "
             "Choose a shorter restore target.")


def preflight_windows_archives(archive, target, limits, path_limit, nested_archives):
    with _open_planned(archive, limits) as (zipped, entries, _):
        for member in entries:
            validate_windows_path(target / "archive" / member, path_limit)
        for name, directory in nested_archives.items():
            entry = entries.get(PurePosixPath(name))
            _require(entry is not None and not entry.is_dir(), f"Candidate ZIP is missing {name}")
            with zipped.open(entry) as stream:
                with _planned_stream(stream, entry.file_size, limits) as (_, nested, _):
                    for member in nested:
                        validate_windows_path(target / directory / member, path_limit)


def _member_chunks(archive, item):
    copied = 0
    with archive.open(item) as incoming:
        while chunk := incoming.read(_CHUNK_BYTES):
            copied += len(chunk)
            _require(copied <= item.file_size, f"ZIP member expanded beyond declared size {item.filename!r}")
            yield chunk
    _require(copied == item.file_size, f"ZIP member differs from declared size {item.filename!r}")


def unpack(archive: Path, destination: Path, limits: ZipLimits = ZipLimits()) -> None:
    destination = windows_io_path(destination)
    with _open_planned(archive, limits) as (zipped, entries, total_bytes):
        _require(shutil.disk_usage(destination.parent).free >= total_bytes,
                 "Insufficient free space for ZIP extraction")
        destination.mkdir()
        try:
            for path, item in entries.items():
                target = destination.joinpath(*path.parts)
                if item.is_dir():
                    for _ in _member_chunks(zipped, item):
                        pass
                    target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with target.open("xb") as outgoing:
                        for chunk in _member_chunks(zipped, item):
                            outgoing.write(chunk)
        except BaseException as error:
            try:
                shutil.rmtree(destination)
            except OSError as cleanup_error:
                error.add_note(f"Could not clean private ZIP extraction directory {destination}: {cleanup_error}")
            raise


def _member_digest(archive, item):
    digest = hashlib.sha256()
    for chunk in _member_chunks(archive, item):
        digest.update(chunk)
    return digest.digest()


def compare_source(accepted: Path, regenerated: Path, limits: ZipLimits = ZipLimits()) -> int:
    with _open_planned(accepted, limits) as (accepted_zip, accepted_entries, _), \
            _open_planned(regenerated, limits) as (regenerated_zip, regenerated_entries, _):
        if accepted_entries.keys() != regenerated_entries.keys():
            missing = sorted(map(str, accepted_entries.keys() - regenerated_entries.keys()))
            unexpected = sorted(map(str, regenerated_entries.keys() - accepted_entries.keys()))
            raise ValueError(f"Source ZIP paths differ from Git checkpoint. Missing ({len(missing)}): {missing[:3]!r}. "
                             f"Unexpected ({len(unexpected)}): {unexpected[:3]!r}")
        files = 0
        for path, accepted_item in accepted_entries.items():
            regenerated_item = regenerated_entries[path]
            _require(accepted_item.is_dir() == regenerated_item.is_dir()
                     and accepted_item.file_size == regenerated_item.file_size,
                     f"Source ZIP entry type or size differs from Git checkpoint {path}")
            _require(_member_digest(accepted_zip, accepted_item) == _member_digest(regenerated_zip, regenerated_item),
                     f"Source ZIP contents differ from Git checkpoint {path}")
            files += not accepted_item.is_dir()
        return files
