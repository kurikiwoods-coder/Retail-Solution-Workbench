import hashlib
import re
import shutil
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from core.database import DatabaseError, connect, inspect_database, migrate

CHECKSUM_SIDECAR_MAX_BYTES = 128


def _digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def _sidecar(path: Path) -> Path:
    return path.with_name(f"{path.name}.sha256")


def _publish(source: Path, destination: Path) -> None:
    with source.open("rb") as incoming, destination.open("xb") as outgoing:
        try:
            shutil.copyfileobj(incoming, outgoing)
            outgoing.flush()
        except BaseException:
            outgoing.close()
            destination.unlink(missing_ok=True)
            raise


def backup(source: Path, destination: Path) -> dict[str, str | int]:
    inspect_database(source)
    if destination.exists() or _sidecar(destination).exists():
        raise FileExistsError("The requested backup or its checksum already exists")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="workbench-backup-", dir=destination.parent) as folder:
        path = Path(folder) / "snapshot.sqlite3"
        with closing(connect(source, "ro")) as original, closing(sqlite3.connect(path)) as snapshot:
            original.backup(snapshot, pages=256)
        result = inspect_database(path)
        checksum = _digest(path)
        manifest = Path(folder) / "snapshot.sha256"
        manifest.write_text(f"{checksum}\n", encoding="ascii")
        _publish(path, destination)
        try:
            _publish(manifest, _sidecar(destination))
        except BaseException:
            destination.unlink(missing_ok=True)
            raise
    return {**result, "sha256": checksum}


def restore(source: Path, destination: Path) -> dict[str, str | int]:
    with _sidecar(source).open("rb", buffering=0) as stream:
        raw_manifest = stream.read(CHECKSUM_SIDECAR_MAX_BYTES + 1)
    manifest = raw_manifest.strip()
    if len(raw_manifest) > CHECKSUM_SIDECAR_MAX_BYTES or not re.fullmatch(b"[0-9a-f]{64}", manifest):
        raise DatabaseError("The backup checksum file is invalid")
    checksum = manifest.decode("ascii")
    if destination.parent.exists():
        raise FileExistsError("Restore requires a new data directory")
    destination.parent.mkdir(parents=True, exist_ok=False)
    try:
        with TemporaryDirectory(prefix="workbench-restore-", dir=destination.parent) as folder:
            staged = Path(folder) / destination.name
            shutil.copyfile(source, staged)
            if _digest(staged) != checksum:
                raise DatabaseError("The backup checksum does not match")
            inspect_database(staged)
            migrate(staged)
            result = inspect_database(staged)
            _publish(staged, destination)
    except BaseException:
        try:
            destination.parent.rmdir()
        except OSError:
            pass
        raise
    return {**result, "source_sha256": checksum}
