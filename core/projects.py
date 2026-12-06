import sqlite3
from datetime import UTC, datetime
from uuid import uuid4


class RecordNotFound(Exception):
    pass


class RecordConflict(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="microseconds").replace("+00:00", "Z")


def _records(connection, table, limit, offset, include_archived, project_id=None):
    filters = []
    arguments = []
    if project_id is not None:
        filters.append("project_id = ?")
        arguments.append(project_id)
    if not include_archived:
        filters.append("status = 'ACTIVE'")
    where = "WHERE " + " AND ".join(filters) if filters else ""
    return connection.execute(
        f"SELECT * FROM {table} {where} ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
        (*arguments, limit, offset),
    ).fetchall()


def _find(connection, table, identifier, project_id=None):
    if project_id is not None:
        return connection.execute(
            f"SELECT * FROM {table} WHERE project_id = ? AND id = ?", (project_id, identifier)
        ).fetchone()
    return connection.execute(f"SELECT * FROM {table} WHERE id = ?", (identifier,)).fetchone()


def _require(record, label, *, active=False):
    if record is None:
        raise RecordNotFound(f"{label} not found")
    if active and record["status"] == "ARCHIVED":
        raise RecordConflict("archived_record", f"{label} is archived")
    return record


def _update(connection, table, record, revision, fields, project_id=None):
    if record["revision"] != revision:
        raise RecordConflict("stale_revision", "The record changed. Reload it before saving.")
    assignments = ", ".join(f"{field} = ?" for field in fields)
    scope = "project_id = ? AND " if project_id is not None else ""
    arguments = (project_id, record["id"]) if project_id is not None else (record["id"],)
    return connection.execute(
        f"""
        UPDATE {table}
        SET {assignments}, revision = revision + 1, updated_at = ?
        WHERE {scope}id = ?
        RETURNING *
        """,
        (*fields.values(), now(), *arguments),
    ).fetchone()


def create_customer(connection, name):
    timestamp = now()
    return connection.execute(
        "INSERT INTO customers (id, name, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING *",
        (str(uuid4()), name, timestamp, timestamp),
    ).fetchone()


def list_customers(connection, limit, offset, include_archived=False):
    return _records(connection, "customers", limit, offset, include_archived)


def require_customer(connection, customer_id, *, active=False):
    return _require(_find(connection, "customers", customer_id), "Customer", active=active)


def edit_customer(connection, customer_id, revision, name):
    customer = require_customer(connection, customer_id, active=True)
    return _update(connection, "customers", customer, revision, {"name": name})


def archive_customer(connection, customer_id, revision):
    customer = require_customer(connection, customer_id, active=True)
    return _update(connection, "customers", customer, revision, {"status": "ARCHIVED"})


def create_project(
    connection: sqlite3.Connection, name: str, *, customer_id: str | None = None,
    scope: str = "", exclusions: str = "", store_count: int | None = None,
    systems: str = "", assumptions: str = "", creation_id: str | None = None,
) -> sqlite3.Row:
    fields = {
        "name": name, "customer_id": customer_id, "scope": scope, "exclusions": exclusions,
        "store_count": store_count, "systems": systems, "assumptions": assumptions,
    }
    if creation_id is not None and (existing := _find(connection, "projects", creation_id)) is not None:
        if existing["revision"] != 1 or existing["status"] != "ACTIVE" or any(
            existing[field] != value for field, value in fields.items()
        ):
            raise RecordConflict("project_create_conflict", "The project creation identifier is already in use")
        return existing
    if customer_id is not None:
        require_customer(connection, customer_id, active=True)
    timestamp = now()
    return connection.execute(
        """
        INSERT INTO projects (
            id, created_at, updated_at, name, customer_id, scope, exclusions, store_count, systems, assumptions
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (creation_id or str(uuid4()), timestamp, timestamp, *fields.values()),
    ).fetchone()


def list_projects(
    connection: sqlite3.Connection, limit: int, offset: int, include_archived: bool = False
) -> list[sqlite3.Row]:
    return _records(connection, "projects", limit, offset, include_archived)


def require_project(
    connection: sqlite3.Connection, project_id: str, *, active: bool = False
) -> sqlite3.Row:
    return _require(_find(connection, "projects", project_id), "Project", active=active)


def edit_project(connection, project_id, revision, changes):
    project = require_project(connection, project_id, active=True)
    if (customer_id := changes.get("customer_id")) is not None and customer_id != project["customer_id"]:
        require_customer(connection, customer_id, active=True)
    fields = ("name", "customer_id", "scope", "exclusions", "store_count", "systems", "assumptions")
    return _update(connection, "projects", project, revision, {key: changes[key] for key in fields if key in changes})


def archive_project(connection, project_id, revision):
    project = require_project(connection, project_id, active=True)
    return _update(connection, "projects", project, revision, {"status": "ARCHIVED"})


def create_stakeholder(connection, project_id, name, *, role="", notes=""):
    require_project(connection, project_id, active=True)
    timestamp = now()
    return connection.execute(
        """
        INSERT INTO stakeholders (project_id, id, name, role, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (project_id, str(uuid4()), name, role, notes, timestamp, timestamp),
    ).fetchone()


def list_stakeholders(connection, project_id, limit, offset, include_archived=False):
    require_project(connection, project_id)
    return _records(connection, "stakeholders", limit, offset, include_archived, project_id)


def require_stakeholder(connection, project_id, stakeholder_id, *, active=False):
    project = require_project(connection, project_id)
    stakeholder = _require(_find(connection, "stakeholders", stakeholder_id, project_id), "Stakeholder")
    _require(project, "Project", active=active)
    return _require(stakeholder, "Stakeholder", active=active)


def edit_stakeholder(connection, project_id, stakeholder_id, revision, changes):
    stakeholder = require_stakeholder(connection, project_id, stakeholder_id, active=True)
    fields = {key: changes[key] for key in ("name", "role", "notes") if key in changes}
    return _update(connection, "stakeholders", stakeholder, revision, fields, project_id)


def archive_stakeholder(connection, project_id, stakeholder_id, revision):
    stakeholder = require_stakeholder(connection, project_id, stakeholder_id, active=True)
    return _update(connection, "stakeholders", stakeholder, revision, {"status": "ARCHIVED"}, project_id)
