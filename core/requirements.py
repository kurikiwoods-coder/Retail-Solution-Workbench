from uuid import uuid4

from core.discovery import require_evidence, require_source_revision_id
from core.projects import RecordConflict, RecordNotFound, now, require_project, require_stakeholder

REQUIREMENT_FIELDS = ("statement", "category", "stakeholder_id", "priority", "acceptance_criterion", "in_scope")
CAPABILITY_FIELDS = (
    "product", "module", "product_version", "statement", "constraints", "source_revision_id",
    "validity", "verification_state",
)


def _identity(connection, table, project_id, identifier):
    row = connection.execute(
        f"SELECT * FROM {table} WHERE project_id = ? AND id = ?", (project_id, identifier)
    ).fetchone()
    if row is None:
        raise RecordNotFound("Requirement not found" if table == "requirements" else "Capability not found")
    return row


def _revisions(connection, table, key, project_id, identifier, limit, offset):
    return connection.execute(
        f"""
        SELECT * FROM {table} WHERE project_id = ? AND {key} = ?
        ORDER BY revision DESC LIMIT ? OFFSET ?
        """,
        (project_id, identifier, limit, offset),
    )


def _requirement_revision(connection, row):
    revision = dict(row)
    revision["in_scope"] = bool(revision["in_scope"])
    revision["evidence_ids"] = [record[0] for record in connection.execute(
        """
        SELECT evidence_id FROM requirement_evidence
        WHERE project_id = ? AND requirement_id = ? AND requirement_revision = ?
        ORDER BY evidence_id
        """,
        (revision["project_id"], revision["requirement_id"], revision["revision"]),
    )]
    return revision


def _read_requirement(connection, identity):
    requirement = dict(identity)
    requirement["uid"] = f"REQ-{requirement.pop('sequence'):04d}"
    requirement["current_revision"] = _requirement_revision(connection, connection.execute(
        """
        SELECT * FROM requirement_revisions
        WHERE project_id = ? AND requirement_id = ? AND revision = ?
        """,
        (identity["project_id"], identity["id"], requirement.pop("revision")),
    ).fetchone())
    return requirement


def require_requirement(connection, project_id, identifier):
    return _read_requirement(connection, _identity(connection, "requirements", project_id, identifier))


def list_requirements(connection, project_id, limit, offset):
    require_project(connection, project_id)
    return [_read_requirement(connection, identity) for identity in connection.execute(
        "SELECT * FROM requirements WHERE project_id = ? ORDER BY sequence LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )]


def list_requirement_revisions(connection, project_id, identifier, limit, offset):
    _identity(connection, "requirements", project_id, identifier)
    return [_requirement_revision(connection, row) for row in _revisions(
        connection, "requirement_revisions", "requirement_id", project_id, identifier, limit, offset,
    )]


def _validate_requirement_references(connection, project_id, fields):
    if fields["stakeholder_id"] is not None:
        require_stakeholder(connection, project_id, fields["stakeholder_id"])
    for evidence_id in fields["evidence_ids"]:
        require_evidence(connection, project_id, evidence_id, active=True)


def _insert_requirement_revision(connection, project_id, identifier, revision, timestamp, fields):
    connection.execute(
        """
        INSERT INTO requirement_revisions (
            project_id, requirement_id, revision, statement, category, stakeholder_id, priority,
            acceptance_criterion, in_scope, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (project_id, identifier, revision, *(fields[key] for key in REQUIREMENT_FIELDS), timestamp),
    )
    connection.executemany(
        "INSERT INTO requirement_evidence VALUES (?, ?, ?, ?)",
        ((project_id, identifier, revision, evidence_id) for evidence_id in dict.fromkeys(fields["evidence_ids"])),
    )


def create_requirement(connection, project_id, fields):
    require_project(connection, project_id, active=True)
    _validate_requirement_references(connection, project_id, fields)
    identifier, timestamp = str(uuid4()), now()
    sequence = connection.execute(
        "SELECT coalesce(max(sequence), 0) + 1 FROM requirements WHERE project_id = ?", (project_id,)
    ).fetchone()[0]
    connection.execute(
        "INSERT INTO requirements VALUES (?, ?, ?, 1, ?, ?)",
        (project_id, identifier, sequence, timestamp, timestamp),
    )
    _insert_requirement_revision(connection, project_id, identifier, 1, timestamp, fields)
    return require_requirement(connection, project_id, identifier)


def _revise(connection, project_id, identifier, revision, table, insert_revision, fields, *, validate_fields=None):
    require_project(connection, project_id, active=True)
    identity = _identity(connection, table, project_id, identifier)
    if identity["revision"] != revision:
        raise RecordConflict("stale_revision", "The record changed. Reload it before saving.")
    if validate_fields is not None:
        validate_fields(connection, project_id, fields)
    timestamp = now()
    insert_revision(connection, project_id, identifier, revision + 1, timestamp, fields)
    connection.execute(
        f"UPDATE {table} SET revision = ?, updated_at = ? WHERE project_id = ? AND id = ?",
        (revision + 1, timestamp, project_id, identifier),
    )


def revise_requirement(connection, project_id, identifier, revision, fields):
    _revise(
        connection, project_id, identifier, revision, "requirements", _insert_requirement_revision, fields,
        validate_fields=_validate_requirement_references,
    )
    return require_requirement(connection, project_id, identifier)


def require_capability_revision(connection, project_id, identifier, revision, *, eligible=False):
    record = connection.execute(
        """
        SELECT * FROM capability_revisions
        WHERE project_id = ? AND capability_id = ? AND revision = ?
        """,
        (project_id, identifier, revision),
    ).fetchone()
    if record is None:
        raise RecordNotFound("Capability revision not found")
    if eligible:
        capability = _identity(connection, "capabilities", project_id, identifier)
        if capability["revision"] != revision or record["validity"] != "ACTIVE" or record["verification_state"] != "VERIFIED":
            raise RecordConflict("ineligible_capability", "Select a current, active and verified capability revision.")
        require_source_revision_id(connection, project_id, record["source_revision_id"], current=True)
    return dict(record)


def _read_capability(connection, identity):
    capability = dict(identity)
    capability["current_revision"] = require_capability_revision(
        connection, identity["project_id"], identity["id"], capability.pop("revision"),
    )
    return capability


def require_capability(connection, project_id, identifier):
    return _read_capability(connection, _identity(connection, "capabilities", project_id, identifier))


def list_capabilities(connection, project_id, limit, offset):
    require_project(connection, project_id)
    return [_read_capability(connection, identity) for identity in connection.execute(
        "SELECT * FROM capabilities WHERE project_id = ? ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )]


def list_capability_revisions(connection, project_id, identifier, limit, offset):
    _identity(connection, "capabilities", project_id, identifier)
    return [dict(row) for row in _revisions(
        connection, "capability_revisions", "capability_id", project_id, identifier, limit, offset,
    )]


def _validate_capability_source(connection, project_id, fields):
    require_source_revision_id(
        connection, project_id, fields["source_revision_id"],
        current=fields["verification_state"] == "VERIFIED" and fields["validity"] == "ACTIVE",
    )


def _insert_capability_revision(connection, project_id, identifier, revision, timestamp, fields):
    connection.execute(
        """
        INSERT INTO capability_revisions (
            project_id, capability_id, revision, product, module, product_version, statement, constraints,
            source_revision_id, validity, verification_state, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (project_id, identifier, revision, *(fields[key] for key in CAPABILITY_FIELDS), timestamp),
    )


def create_capability(connection, project_id, fields):
    require_project(connection, project_id, active=True)
    _validate_capability_source(connection, project_id, fields)
    identifier, timestamp = str(uuid4()), now()
    connection.execute("INSERT INTO capabilities VALUES (?, ?, 1, ?, ?)", (project_id, identifier, timestamp, timestamp))
    _insert_capability_revision(connection, project_id, identifier, 1, timestamp, fields)
    return require_capability(connection, project_id, identifier)


def revise_capability(connection, project_id, identifier, revision, fields):
    _revise(
        connection, project_id, identifier, revision, "capabilities", _insert_capability_revision, fields,
        validate_fields=_validate_capability_source,
    )
    return require_capability(connection, project_id, identifier)
