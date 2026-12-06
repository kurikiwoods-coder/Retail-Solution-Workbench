import ctypes
import errno
import hashlib
import json
import logging
import os
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import BinaryIO
from uuid import UUID, uuid4

LOGGER = logging.getLogger(__name__)
OWNER = "owner.json"
LEASE = "lease"
SNAPSHOT = "snapshot.sqlite3"
MANIFEST = "snapshot.sha256"
PAYLOAD = "payload"


def sidecar(path: Path) -> Path:
    return path.with_name(f"{path.name}.sha256")


def sync_directory(path: Path) -> None:
    if os.name != "nt":
        descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)


def private_file(path: Path) -> BinaryIO:
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY | getattr(os, "O_BINARY", 0)
    return os.fdopen(os.open(path, flags, 0o600), "wb")


def publish_directory(source: Path, target: Path) -> None:
    """Move a prepared directory without replacing even an empty target."""
    if os.name == "nt":
        source.rename(target)
        return
    libc = ctypes.CDLL(None, use_errno=True)
    if sys.platform == "linux" and (rename := getattr(libc, "renameat2", None)) is not None:
        rename.argtypes = (ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint)
        rename.restype = ctypes.c_int
        at_fdcwd, rename_noreplace = -100, 1
        result = rename(at_fdcwd, os.fsencode(source), at_fdcwd, os.fsencode(target), rename_noreplace)
    elif sys.platform == "darwin" and (rename := getattr(libc, "renamex_np", None)) is not None:
        rename.argtypes = (ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint)
        rename.restype = ctypes.c_int
        rename_excl = 0x00000004
        result = rename(os.fsencode(source), os.fsencode(target), rename_excl)
    else:
        raise OSError(errno.ENOTSUP, "Atomic no-replace directory publication is unavailable", target)
    if result:
        error = ctypes.get_errno()
        raise OSError(error, os.strerror(error), target)


def _lock(stream: BinaryIO) -> bool:
    try:
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as failure:
        if failure.errno in (errno.EACCES, errno.EAGAIN):
            return False
        raise
    return True


def _is_link(path: Path) -> bool:
    return path.is_symlink() or path.is_junction()


def _same_file(first: Path, second: Path) -> bool:
    try:
        return first.samefile(second)
    except FileNotFoundError:
        return False


def _database_names(name: str) -> set[str]:
    return {name, f"{name}-journal", f"{name}-wal", f"{name}-shm"}


def _ordinary_files(folder: Path, allowed: set[str]) -> list[Path]:
    entries = list(folder.iterdir())
    if any(path.name not in allowed or _is_link(path) or not path.is_file() for path in entries):
        raise OSError("Staging contains unfamiliar entries")
    return entries


def _cleanup_locked(stage: Path, operation: str, target: Path, database_name: str) -> None:
    entries = list(stage.iterdir())
    allowed = {OWNER, LEASE, *_database_names(SNAPSHOT), MANIFEST} if operation == "backup" else {OWNER, LEASE, PAYLOAD}
    if any(path.name not in allowed or _is_link(path) for path in entries):
        raise OSError("Staging contains unfamiliar entries")
    payload = stage / PAYLOAD
    files = [path for path in entries if path != payload]
    if any(not path.is_file() for path in files):
        raise OSError("Staging contains unfamiliar entries")
    if payload in entries:
        for path in _ordinary_files(payload, _database_names(database_name)):
            path.unlink()
        payload.rmdir()
    if operation == "backup":
        manifest = sidecar(target)
        if (not _is_link(manifest) and _same_file(stage / MANIFEST, manifest)
                and not _same_file(stage / SNAPSHOT, target)):
            manifest.unlink()
            sync_directory(target.parent)
        (stage / MANIFEST).unlink(missing_ok=True)
    for path in files:
        if path.name not in (OWNER, LEASE, MANIFEST):
            path.unlink()
    (stage / OWNER).unlink(missing_ok=True)


def _finish_cleanup(stage: Path) -> None:
    try:
        (stage / LEASE).unlink(missing_ok=True)
        stage.rmdir()
    except FileNotFoundError:
        pass
    except OSError:
        LOGGER.warning("Workbench staging requires manual review: %s", stage.name)


def _verified_owner(stage: Path, operation: str, token: str, identifier: str) -> bool:
    marker = stage / OWNER
    if _is_link(marker):
        return False
    try:
        with marker.open("rb") as stream:
            raw = stream.read(1025)
        owner = json.loads(raw) if len(raw) <= 1024 else {}
        return (isinstance(owner, dict) and owner.get("version") == 1
                and owner.get("operation") == operation and owner.get("target") == token
                and owner.get("identifier") == identifier
                and datetime.fromisoformat(owner["created_at"]).tzinfo is not None)
    except (ValueError, KeyError, TypeError):
        return False


def _recover(parent: Path, prefix: str, operation: str, token: str, target: Path, database_name: str) -> None:
    for stage in parent.glob(f"{prefix}*"):
        identifier = stage.name[len(prefix):]
        try:
            if UUID(hex=identifier).hex != identifier or _is_link(stage) or not stage.is_dir():
                continue
        except ValueError:
            continue
        lease = stage / LEASE
        marker = stage / OWNER
        if _is_link(lease) or not lease.is_file() or not marker.is_file():
            LOGGER.warning("Workbench staging ownership is unverified: %s", stage.name)
            continue
        try:
            with lease.open("r+b") as stream:
                if not _lock(stream):
                    continue
                if not _verified_owner(stage, operation, token, identifier):
                    LOGGER.warning("Workbench staging ownership is unverified: %s", stage.name)
                    continue
                _cleanup_locked(stage, operation, target, database_name)
            _finish_cleanup(stage)
        except FileNotFoundError:
            pass
        except OSError:
            LOGGER.warning("Workbench staging requires manual review: %s", stage.name)


@contextmanager
def staging(operation: str, target: Path, database_name: str) -> Iterator[Path]:
    parent = target.parent
    token = hashlib.sha256(os.fsencode(os.path.normcase(str(target)))).hexdigest()
    prefix = f".workbench-{operation}-{token[:16]}-"
    _recover(parent, prefix, operation, token, target, database_name)
    identifier = uuid4().hex
    stage = parent / (prefix + identifier)
    stage.mkdir(mode=0o700)
    cleaned = False
    try:
        with (stage / LEASE).open("x+b") as stream:
            if not _lock(stream):
                raise OSError("Could not lock new Workbench staging")
            try:
                owner = {"version": 1, "operation": operation, "target": token,
                         "identifier": identifier, "created_at": datetime.now(UTC).isoformat()}
                with private_file(stage / OWNER) as marker:
                    marker.write(json.dumps(owner).encode("ascii"))
                    marker.flush()
                    os.fsync(marker.fileno())
                sync_directory(stage)
                sync_directory(parent)
                yield stage
            finally:
                try:
                    _cleanup_locked(stage, operation, target, database_name)
                    cleaned = True
                except OSError:
                    LOGGER.warning("Workbench staging requires manual review: %s", stage.name)
    finally:
        if cleaned:
            _finish_cleanup(stage)
