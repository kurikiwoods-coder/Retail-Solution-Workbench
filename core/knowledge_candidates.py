from uuid import uuid4

from core import fit_gap, knowledge, knowledge_provider, requirements
from core.database import transaction
from core.localization import DEFAULT_LOCALE, Locale
from core.projects import RecordConflict, RecordNotFound, now, require_project
from core.write_operations import WriteOperation


def _matching_capability(connection, project_id, source_revision_id, statement):
    return connection.execute(
        """
        SELECT capability.capability_id AS id, capability.revision
        FROM capability_revisions AS capability
        JOIN capabilities AS identity ON identity.project_id = capability.project_id
            AND identity.id = capability.capability_id AND identity.revision = capability.revision
        WHERE capability.project_id = ? AND capability.source_revision_id = ?
            AND capability.validity = 'ACTIVE' AND capability.verification_state = 'VERIFIED'
            AND instr(?, capability.statement) > 0
        ORDER BY length(capability.statement) DESC, capability.capability_id
        LIMIT 2
        """,
        (project_id, source_revision_id, statement),
    ).fetchall()


def _assert_current_requirement(connection, project_id, requirement_id, revision):
    if requirements.require_requirement(connection, project_id, requirement_id)["current_revision"]["revision"] != revision:
        raise RecordConflict("stale_revision", "The requirement changed. Reload it before continuing.")


def _check_pins(connection, project_id, row, *, provider_only=False):
    try:
        citation = knowledge.require_citation(
            connection, project_id, row["chunk_id"], provider_only=provider_only,
        )
    except RecordNotFound:
        raise RecordConflict("stale_citation", "The pinned citation is no longer eligible.") from None
    if citation["source_revision_id"] != row["source_revision_id"]:
        raise RecordConflict("stale_evidence", "The citation changed.")
    if row["task"] == "FIT_GAP":
        _assert_current_requirement(connection, project_id, row["requirement_id"], row["requirement_revision"])
        capability = requirements.require_capability_revision(
            connection, project_id, row["capability_id"], row["capability_revision"], eligible=True,
        )
        if capability["source_revision_id"] != citation["source_revision_id"]:
            raise RecordConflict("stale_evidence", "The capability source changed.")


_CANDIDATES = """
    SELECT candidate.*, run.task, run.requirement_id, run.requirement_revision
    FROM knowledge_candidates AS candidate
    JOIN knowledge_runs AS run ON run.project_id = candidate.project_id AND run.id = candidate.run_id
    WHERE candidate.project_id = ?
"""


def _candidate(connection, project_id, identifier):
    row = connection.execute(_CANDIDATES + " AND candidate.id = ?", (project_id, identifier)).fetchone()
    if row is None:
        raise RecordNotFound("Knowledge candidate not found")
    return row


def _serialize(connection, row):
    project_id = row["project_id"]
    review = connection.execute(
        """
        SELECT decision, reviewer, rationale, statement, result_id, created_at
        FROM knowledge_candidate_reviews WHERE project_id = ? AND candidate_id = ?
        """,
        (project_id, row["id"]),
    ).fetchone()
    citation = knowledge.require_citation(connection, project_id, row["chunk_id"], current=False)
    try:
        _check_pins(connection, project_id, row)
        stale = False
    except (RecordConflict, RecordNotFound):
        stale = True
    return {
        **{key: row[key] for key in ("id", "run_id", "task", "statement", "created_at", "requirement_id",
                                    "requirement_revision", "capability_id", "capability_revision")},
        "status": review["decision"] if review else ("STALE" if stale else "PENDING"),
        "stale": stale,
        "citation": citation,
        "review": dict(review) if review else None,
    }


def list_candidates(connection, project_id, limit, offset):
    require_project(connection, project_id)
    return [_serialize(connection, row) for row in connection.execute(
        _CANDIDATES + " ORDER BY candidate.created_at DESC, candidate.id LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )]


def _serialize_run(connection, row):
    return {
        **{key: row[key] for key in ("id", "task", "query", "status", "reason", "created_at")},
        "candidates": [_serialize(connection, item) for item in connection.execute(
            _CANDIDATES + " AND candidate.run_id = ? ORDER BY candidate.id", (row["project_id"], row["id"]),
        )],
    }


def list_runs(connection, project_id, limit, offset):
    require_project(connection, project_id)
    return [_serialize_run(connection, row) for row in connection.execute(
        "SELECT * FROM knowledge_runs WHERE project_id = ? ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )]


def _run_inputs(connection, project_id, fields, kind):
    require_project(connection, project_id, active=True)
    if fields["task"] == "FIT_GAP":
        _assert_current_requirement(connection, project_id, fields["requirement_id"], fields["requirement_revision"])
    if kind is None:
        return []
    return knowledge.search(connection, project_id, fields["query"], 5, provider_only=True)


def _generate(kind, model, fields, citations, locale: Locale):
    if kind is None:
        return "DISABLED", "no_provider", []
    fixture_failure = kind == "FIXTURE" and fields["query"].casefold() in {"timeout fixture", "malformed fixture"}
    if not citations and not fixture_failure:
        return "ABSTAINED", "no_evidence", []
    try:
        guessed = knowledge_provider.generate(kind, model, fields["task"], fields["query"], citations, locale=locale)
        found = knowledge_provider.validate(guessed, citations)
    except knowledge_provider.ProviderError as exc:
        reason = str(exc)
        return ("ABSTAINED" if reason == "unsupported" else "FAILED"), reason, []
    return ("COMPLETED", None, found) if found else ("ABSTAINED", "unsupported", [])


def _confirmed_rows(connection, project_id, fields, found):
    rows = []
    if fields["task"] == "FIT_GAP":
        _assert_current_requirement(connection, project_id, fields["requirement_id"], fields["requirement_revision"])
    for original, statement in found:
        citation = knowledge.require_citation(connection, project_id, original["chunk_id"], provider_only=True)
        if citation != original:
            raise RecordConflict("stale_evidence", "The citation changed before the run was saved.")
        capability_id = capability_revision = None
        if fields["task"] == "FIT_GAP":
            matched = _matching_capability(connection, project_id, citation["source_revision_id"], statement)
            if len(matched) != 1:
                continue
            capability_id, capability_revision = matched[0]["id"], matched[0]["revision"]
        rows.append((str(uuid4()), citation["chunk_id"], citation["source_revision_id"], statement,
                     capability_id, capability_revision))
    return rows


def run(database, project_id, fields, kind, model, *, locale: Locale = DEFAULT_LOCALE,
        operation: WriteOperation | None = None):
    if fields["authorized"] is not True:
        raise RecordConflict("provider_authorization_required", "Authorize this run before using a provider.")
    with transaction(database, write=operation is not None) as connection:
        if operation is not None:
            operation.reserve(connection)
        citations = _run_inputs(connection, project_id, fields, kind)
    status, reason, found = _generate(kind, model, fields, citations, locale)
    identifier, timestamp = str(uuid4()), now()
    with transaction(database, write=True) as connection:
        try:
            require_project(connection, project_id, active=True)
        except (RecordNotFound, RecordConflict) as failure:
            if operation is None:
                raise
            raise RecordConflict("operation_pending", "The write outcome is still unresolved.") from failure
        rows = []
        if status == "COMPLETED":
            try:
                rows = _confirmed_rows(connection, project_id, fields, found)
                if not rows:
                    status, reason = "ABSTAINED", "unsupported"
            except (RecordConflict, RecordNotFound):
                status, reason = "ABSTAINED", "input_changed"
        connection.execute(
            """
            INSERT INTO knowledge_runs
            (project_id, id, task, query, status, reason, requirement_id, requirement_revision, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (project_id, identifier, fields["task"], fields["query"], status, reason, fields["requirement_id"],
             fields["requirement_revision"], timestamp),
        )
        connection.executemany(
            """
            INSERT INTO knowledge_candidates
            (project_id, run_id, created_at, id, chunk_id, source_revision_id, statement,
             capability_id, capability_revision)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [(project_id, identifier, timestamp, *row) for row in rows],
        )
        result = _serialize_run(connection, connection.execute(
            "SELECT * FROM knowledge_runs WHERE project_id = ? AND id = ?", (project_id, identifier),
        ).fetchone())
        if operation is not None:
            operation.complete(connection, result)
        return result


def review(connection, project_id, candidate_id, fields):
    require_project(connection, project_id, active=True)
    candidate = _candidate(connection, project_id, candidate_id)
    existing = connection.execute(
        "SELECT 1 FROM knowledge_candidate_reviews WHERE project_id = ? AND candidate_id = ?",
        (project_id, candidate_id),
    ).fetchone()
    if existing:
        raise RecordConflict("already_reviewed", "This candidate has already been reviewed.")
    decision = fields["decision"]
    statement = fields["statement"] if decision == "EDITED" else candidate["statement"]
    if not statement:
        raise RecordConflict("review_fields_required", "Enter the edited statement.")
    result_id = None
    if decision != "REJECTED":
        _check_pins(connection, project_id, candidate, provider_only=True)
        if candidate["task"] == "REQUIREMENT":
            if any(fields[key] is None for key in ("category", "priority", "acceptance_criterion")):
                raise RecordConflict("review_fields_required", "Enter the requirement category, priority and acceptance criterion.")
            evidence = knowledge.create_evidence(connection, project_id, candidate["chunk_id"])
            result_id = requirements.create_requirement(connection, project_id, {
                "statement": statement, "category": fields["category"], "priority": fields["priority"],
                "acceptance_criterion": fields["acceptance_criterion"], "in_scope": True,
                "stakeholder_id": None, "evidence_ids": [evidence["id"]],
            })["id"]
        else:
            result_id = fit_gap.create_candidate(connection, project_id, candidate["requirement_id"], {
                "revision": candidate["requirement_revision"], "capability_id": candidate["capability_id"],
                "capability_revision": candidate["capability_revision"],
            })["id"]
    connection.execute(
        """
        INSERT INTO knowledge_candidate_reviews
        (project_id, candidate_id, decision, reviewer, rationale, statement, result_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (project_id, candidate_id, decision, fields["reviewer"], fields["rationale"], statement, result_id, now()),
    )
    return _serialize(connection, candidate)
