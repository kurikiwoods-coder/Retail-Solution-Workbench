from hashlib import sha256
from uuid import uuid4

from core.projects import RecordConflict, RecordNotFound, now, require_project, require_stakeholder


class InvalidExcerpt(ValueError):
    pass


def _digest(text):
    return sha256(text.encode("utf-8")).hexdigest()


def _source_row(connection, project_id, source_id, *, active=False):
    source = connection.execute(
        "SELECT * FROM sources WHERE project_id = ? AND id = ?", (project_id, source_id)
    ).fetchone()
    if source is None:
        raise RecordNotFound("Source not found")
    if active and source["status"] == "ARCHIVED":
        raise RecordConflict("archived_record", "Source is archived")
    return source


def _serialize_source(connection, source):
    record = dict(source)
    revision = record.pop("revision")
    record["current_revision"] = require_source_revision(connection, source["project_id"], source["id"], revision)
    return record


def require_source(connection, project_id, source_id):
    return _serialize_source(connection, _source_row(connection, project_id, source_id))


def require_source_revision(connection, project_id, source_id, revision):
    record = connection.execute(
        """
        SELECT * FROM source_revisions
        WHERE project_id = ? AND source_id = ? AND revision = ?
        """,
        (project_id, source_id, revision),
    ).fetchone()
    if record is None:
        raise RecordNotFound("Source revision not found")
    return dict(record)


def list_sources(connection, project_id, limit, offset, include_archived=False):
    require_project(connection, project_id)
    records = connection.execute(
        """
        SELECT * FROM sources WHERE project_id = ? AND (? OR status = 'ACTIVE')
        ORDER BY created_at DESC, id LIMIT ? OFFSET ?
        """,
        (project_id, include_archived, limit, offset),
    )
    return [_serialize_source(connection, source) for source in records]


def list_source_revisions(connection, project_id, source_id, limit, offset):
    _source_row(connection, project_id, source_id)
    return [dict(record) for record in connection.execute(
        """
        SELECT * FROM source_revisions WHERE project_id = ? AND source_id = ?
        ORDER BY revision DESC LIMIT ? OFFSET ?
        """,
        (project_id, source_id, limit, offset),
    )]


def _validate_source_stakeholder(connection, project_id, fields):
    stakeholder_id = fields.get("stakeholder_id")
    if stakeholder_id is not None:
        require_stakeholder(connection, project_id, stakeholder_id)


def _insert_source_revision(connection, project_id, source_id, revision, timestamp, fields):
    connection.execute(
        """
        INSERT INTO source_revisions (
            project_id, id, source_id, revision, title, type, origin, authorization,
            content, stakeholder_id, sha256, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            project_id, str(uuid4()), source_id, revision, fields["title"], fields["type"], fields["origin"],
            fields["authorization"], fields["content"], fields.get("stakeholder_id"), _digest(fields["content"]), timestamp,
        ),
    )


def create_source(connection, project_id, fields):
    require_project(connection, project_id, active=True)
    _validate_source_stakeholder(connection, project_id, fields)
    timestamp, source_id = now(), str(uuid4())
    connection.execute(
        "INSERT INTO sources (project_id, id, revision, created_at, updated_at) VALUES (?, ?, 1, ?, ?)",
        (project_id, source_id, timestamp, timestamp),
    )
    _insert_source_revision(connection, project_id, source_id, 1, timestamp, fields)
    return require_source(connection, project_id, source_id)


def revise_source(connection, project_id, source_id, revision, fields):
    require_project(connection, project_id, active=True)
    source = _source_row(connection, project_id, source_id, active=True)
    if source["revision"] != revision:
        raise RecordConflict("stale_revision", "The source changed. Reload it before saving.")
    _validate_source_stakeholder(connection, project_id, fields)
    timestamp = now()
    _insert_source_revision(connection, project_id, source_id, revision + 1, timestamp, fields)
    connection.execute(
        "UPDATE sources SET revision = ?, updated_at = ? WHERE project_id = ? AND id = ?",
        (revision + 1, timestamp, project_id, source_id),
    )
    return require_source(connection, project_id, source_id)


def archive_source(connection, project_id, source_id, revision):
    require_project(connection, project_id, active=True)
    source = _source_row(connection, project_id, source_id, active=True)
    if source["revision"] != revision:
        raise RecordConflict("stale_revision", "The source changed. Reload it before archiving.")
    connection.execute(
        "UPDATE sources SET status = 'ARCHIVED', updated_at = ? WHERE project_id = ? AND id = ?",
        (now(), project_id, source_id),
    )
    return require_source(connection, project_id, source_id)


def require_evidence(connection, project_id, evidence_id, *, active=False, current=False):
    record = connection.execute(
        """
        SELECT snippet.*, revision.source_id
        FROM evidence_snippets AS snippet
        JOIN source_revisions AS revision
            ON revision.project_id = snippet.project_id AND revision.id = snippet.source_revision_id
        WHERE snippet.project_id = ? AND snippet.id = ?
        """,
        (project_id, evidence_id),
    ).fetchone()
    if record is None:
        raise RecordNotFound("Evidence snippet not found")
    if active or current:
        if record["status"] == "ARCHIVED":
            raise RecordConflict("archived_record", "Evidence snippet is archived")
        _source_row(connection, project_id, record["source_id"], active=True)
        if current:
            require_source_revision_id(connection, project_id, record["source_revision_id"], current=True)
    return dict(record)


def require_source_revision_id(connection, project_id, revision_id, *, current=False):
    record = connection.execute(
        "SELECT * FROM source_revisions WHERE project_id = ? AND id = ?", (project_id, revision_id)
    ).fetchone()
    if record is None:
        raise RecordNotFound("Source revision not found")
    if current:
        source = _source_row(connection, project_id, record["source_id"], active=True)
        if record["revision"] != source["revision"]:
            raise RecordConflict("stale_evidence", "Source has a newer revision.")
    return dict(record)


def list_evidence(connection, project_id, limit, offset, include_archived=False, *, include_provenance=False):
    require_project(connection, project_id)
    provenance = ", revision.title AS source_revision_title, revision.revision AS source_revision, " \
        "source.revision AS current_source_revision" if include_provenance else ""
    return [dict(record) for record in connection.execute(
        f"""
        SELECT snippet.*, revision.source_id{provenance}
        FROM evidence_snippets AS snippet
        JOIN source_revisions AS revision
            ON revision.project_id = snippet.project_id AND revision.id = snippet.source_revision_id
        JOIN sources AS source ON source.project_id = revision.project_id AND source.id = revision.source_id
        WHERE snippet.project_id = ? AND (? OR (snippet.status = 'ACTIVE' AND source.status = 'ACTIVE'))
        ORDER BY snippet.created_at DESC, snippet.id LIMIT ? OFFSET ?
        """,
        (project_id, include_archived, limit, offset),
    )]


def create_evidence(connection, project_id, source_revision_id, locator, excerpt):
    require_project(connection, project_id, active=True)
    revision = connection.execute(
        "SELECT * FROM source_revisions WHERE project_id = ? AND id = ?", (project_id, source_revision_id)
    ).fetchone()
    if revision is None:
        raise RecordNotFound("Source revision not found")
    _source_row(connection, project_id, revision["source_id"], active=True)
    if excerpt not in revision["content"]:
        raise InvalidExcerpt("The excerpt must match text in the recorded source revision.")
    evidence_id = str(uuid4())
    connection.execute(
        """
        INSERT INTO evidence_snippets (project_id, id, source_revision_id, locator, excerpt, sha256, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (project_id, evidence_id, source_revision_id, locator, excerpt, _digest(excerpt), now()),
    )
    return require_evidence(connection, project_id, evidence_id)


def archive_evidence(connection, project_id, evidence_id):
    require_project(connection, project_id, active=True)
    require_evidence(connection, project_id, evidence_id)
    connection.execute(
        "UPDATE evidence_snippets SET status = 'ARCHIVED' WHERE project_id = ? AND id = ?",
        (project_id, evidence_id),
    )
    return require_evidence(connection, project_id, evidence_id)
