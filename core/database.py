import os
import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote

from core.local_paths import filesystem_path

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
APPLICATION_ID = 0x52535742
REVISION_HEAD_MIGRATION = 8
KNOWLEDGE_MIGRATION = 12


class DatabaseError(Exception):
    pass


def connect(path: Path, mode: str = "rw") -> sqlite3.Connection:
    path = filesystem_path(path).resolve()
    uri = f"file:{quote(str(path), safe='')}" if os.name == "nt" else path.as_uri()
    connection = sqlite3.connect(f"{uri}?mode={mode}", uri=True, timeout=5)
    try:
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA trusted_schema = OFF")
        if hasattr(sqlite3, "SQLITE_DBCONFIG_DEFENSIVE"):
            connection.setconfig(sqlite3.SQLITE_DBCONFIG_DEFENSIVE, True)
    except BaseException:
        connection.close()
        raise
    return connection


@contextmanager
def transaction(path: Path, *, write: bool = False) -> Iterator[sqlite3.Connection]:
    with closing(connect(path)) as connection:
        connection.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        with connection:
            yield connection


def _migrations() -> list[Path]:
    scripts = sorted(MIGRATIONS.glob("[0-9][0-9][0-9][0-9]_*.sql"))
    versions = [int(script.name[:4]) for script in scripts]
    if not scripts or versions != list(range(1, len(scripts) + 1)):
        raise DatabaseError("Database migrations are missing, duplicated or out of order")
    return scripts


def _execute_migration(connection: sqlite3.Connection, script: Path) -> None:
    pending = ""
    for line in script.read_text(encoding="utf-8").splitlines(keepends=True):
        pending += line
        if sqlite3.complete_statement(pending):
            connection.execute(pending)
            pending = ""
    if pending.strip():
        raise DatabaseError(f"Incomplete migration statement in {script.name}")


def _pragma(connection: sqlite3.Connection, name: str) -> int:
    return connection.execute(f"PRAGMA {name}").fetchone()[0]


def _migrate_to(connection: sqlite3.Connection, scripts: list[Path], target: int) -> None:
    with connection:
        connection.execute("BEGIN IMMEDIATE")
        previous = _pragma(connection, "user_version")
        application = _pragma(connection, "application_id")
        if previous == 0 and application == 0:
            if connection.execute("SELECT 1 FROM sqlite_schema LIMIT 1").fetchone():
                raise DatabaseError("The database is unversioned and already contains objects")
            connection.execute(f"PRAGMA application_id = {APPLICATION_ID}")
        elif application != APPLICATION_ID or previous < 1:
            raise DatabaseError("The database belongs to a different application")
        if previous > len(scripts):
            raise DatabaseError("The database schema is newer than this application")
        for version, script in enumerate(scripts[previous:target], start=previous + 1):
            _execute_migration(connection, script)
            connection.execute(f"PRAGMA user_version = {version}")
        if connection.execute("PRAGMA foreign_key_check").fetchone() is not None:
            raise DatabaseError(f"SQLite foreign key check failed migrating to schema {target}")


def migrate(path: Path) -> int:
    scripts = _migrations()
    filesystem_path(path).parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(path, "rwc")) as connection:
        if _pragma(connection, "user_version") < REVISION_HEAD_MIGRATION <= len(scripts):
            _migrate_to(connection, scripts, REVISION_HEAD_MIGRATION - 1)
            connection.execute("PRAGMA foreign_keys = OFF")
            try:
                _migrate_to(connection, scripts, REVISION_HEAD_MIGRATION)
            finally:
                connection.execute("PRAGMA foreign_keys = ON")
        _migrate_to(connection, scripts, len(scripts))
    return len(scripts)


def inspect_database(path: Path) -> dict[str, str | int]:
    with closing(connect(path, "ro")) as connection:
        connection.execute("BEGIN")
        if _pragma(connection, "application_id") != APPLICATION_ID:
            raise DatabaseError("The database belongs to a different application")
        version = _pragma(connection, "user_version")
        if not 1 <= version <= len(_migrations()):
            raise DatabaseError("Unsupported database schema version")
        result = [row[0] for row in connection.execute("PRAGMA integrity_check")]
        if result != ["ok"]:
            raise DatabaseError("SQLite integrity check failed")
        if connection.execute("PRAGMA foreign_key_check").fetchone() is not None:
            raise DatabaseError("SQLite foreign key check failed")
        if version >= KNOWLEDGE_MIGRATION:
            for content, checksum in connection.execute("SELECT content, sha256 FROM knowledge_attachments"):
                if sha256(content).hexdigest() != checksum:
                    raise DatabaseError("A knowledge attachment failed its SHA-256 check")
            for content, checksum in connection.execute("SELECT text, sha256 FROM knowledge_chunks"):
                if sha256(content.encode("utf-8")).hexdigest() != checksum:
                    raise DatabaseError("A knowledge citation failed its SHA-256 check")
    return {"schema_version": version, "integrity": "ok", "foreign_keys": "ok"}
