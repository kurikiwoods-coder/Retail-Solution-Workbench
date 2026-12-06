import hashlib
import os
import re
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path

from core.backup_staging import (
    MANIFEST, PAYLOAD, SNAPSHOT, private_file, publish_directory, sidecar, staging, sync_directory,
)
from core.database import DatabaseError, connect, inspect_database, migrate
from core.local_paths import filesystem_path

CHECKSUM_SIDECAR_MAX_BYTES = 128


def _digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _sync_file(path: Path) -> None:
    with path.open("r+b") as stream:
        os.fsync(stream.fileno())


def _finalize_database(connection: sqlite3.Connection) -> None:
    if connection.execute("PRAGMA journal_mode = DELETE").fetchone()[0] != "delete":
        raise DatabaseError("The SQLite database could not be finalized as a standalone file")


def _capture(source: Path, snapshot: Path) -> None:
    private_file(snapshot).close()
    with closing(connect(source, "ro")) as original, closing(sqlite3.connect(snapshot)) as copied:
        original.backup(copied, pages=256)
        _finalize_database(copied)


def _publish_backup(snapshot: Path, manifest: Path, destination: Path) -> None:
    checksum_file = sidecar(destination)
    os.link(manifest, checksum_file)
    sync_directory(destination.parent)
    os.link(snapshot, destination)
    sync_directory(destination.parent)
    if not destination.samefile(snapshot) or not checksum_file.samefile(manifest):
        raise DatabaseError("The published backup does not match its verified staging files")


def backup(source: Path, destination: Path) -> dict[str, str | int]:
    destination = filesystem_path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination = destination.parent.resolve() / destination.name
    with staging("backup", destination, destination.name) as folder:
        if os.path.lexists(destination) or os.path.lexists(sidecar(destination)):
            raise FileExistsError("The requested backup or its checksum already exists")
        snapshot = folder / SNAPSHOT
        _capture(source, snapshot)
        _sync_file(snapshot)
        result = inspect_database(snapshot)
        checksum = _digest(snapshot)
        manifest = folder / MANIFEST
        with private_file(manifest) as stream:
            stream.write(f"{checksum}\n".encode("ascii"))
            stream.flush()
            os.fsync(stream.fileno())
        sync_directory(folder)
        _publish_backup(snapshot, manifest, destination)
    return {**result, "sha256": checksum}


def _read_checksum(source: Path) -> str:
    with sidecar(source).open("rb", buffering=0) as stream:
        raw_manifest = stream.read(CHECKSUM_SIDECAR_MAX_BYTES + 1)
    manifest = raw_manifest.strip()
    if len(raw_manifest) > CHECKSUM_SIDECAR_MAX_BYTES or not re.fullmatch(b"[0-9a-f]{64}", manifest):
        raise DatabaseError("The backup checksum file is invalid")
    return manifest.decode("ascii")


def restore(source: Path, destination: Path) -> dict[str, str | int]:
    source = filesystem_path(source)
    destination = filesystem_path(destination)
    checksum = _read_checksum(source)
    data_directory = destination.absolute().parent
    data_directory.parent.mkdir(parents=True, exist_ok=True)
    data_directory = data_directory.parent.resolve() / data_directory.name
    with staging("restore", data_directory, destination.name) as folder:
        if os.path.lexists(data_directory):
            raise FileExistsError("Restore requires a new data directory")
        payload = folder / PAYLOAD
        payload.mkdir(mode=0o700)
        staged = payload / destination.name
        with source.open("rb") as incoming, private_file(staged) as outgoing:
            shutil.copyfileobj(incoming, outgoing)
        if _digest(staged) != checksum:
            raise DatabaseError("The backup checksum does not match")
        inspect_database(staged)
        migrate(staged)
        with closing(connect(staged)) as connection:
            _finalize_database(connection)
        _sync_file(staged)
        result = inspect_database(staged)
        expected = staged.stat()
        sync_directory(payload)
        publish_directory(payload, data_directory)
        sync_directory(data_directory.parent)
        if not os.path.samestat(expected, (data_directory / destination.name).stat()):
            raise DatabaseError("The published database does not match its verified staging file")
    return {**result, "source_sha256": checksum}
