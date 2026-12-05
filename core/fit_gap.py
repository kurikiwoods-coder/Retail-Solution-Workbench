import re
from uuid import uuid4

from core.discovery import require_evidence
from core.projects import RecordConflict, RecordNotFound, now, require_project
from core.requirements import require_capability_revision, require_requirement

CATEGORIES = ("STANDARD", "CONFIGURATION", "INTEGRATION", "CUSTOMIZATION", "UNSUPPORTED", "UNKNOWN")
TOKEN = re.compile(r"[\u3400-\u9fff]|[^\W_\u3400-\u9fff]+")


def _requirement_identity(connection, project_id, requirement_id):
    row = connection.execute(
        "SELECT * FROM requirements WHERE project_id = ? AND id = ?", (project_id, requirement_id)
    ).fetchone()
    if row is None:
        raise RecordNotFound("Requirement not found")
    return row


def _candidate(connection, project_id, candidate_id):
    row = connection.execute(
        "SELECT * FROM fit_gap_candidates WHERE project_id = ? AND id = ?", (project_id, candidate_id)
    ).fetchone()
    if row is None:
        raise RecordNotFound("Candidate not found")
    return row


def list_candidates(connection, project_id, requirement_id, revision=None):
    requirement = _requirement_identity(connection, project_id, requirement_id)
    target_revision = requirement["revision"] if revision is None else revision
    if target_revision != requirement["revision"] and not connection.execute(
        "SELECT 1 FROM requirement_revisions WHERE project_id = ? AND requirement_id = ? AND revision = ?",
        (project_id, requirement_id, target_revision),
    ).fetchone():
        raise RecordNotFound("Requirement revision not found")
    return [dict(row) for row in connection.execute(
        """
        SELECT * FROM fit_gap_candidates
        WHERE project_id = ? AND requirement_id = ? AND requirement_revision = ?
        ORDER BY created_at DESC, id
        """,
        (project_id, requirement_id, target_revision),
    )]


def create_candidate(connection, project_id, requirement_id, fields, origin="MANUAL", similarity=None):
    require_project(connection, project_id, active=True)
    requirement = _requirement_identity(connection, project_id, requirement_id)
    if requirement["revision"] != fields["revision"]:
        raise RecordConflict("stale_revision", "The requirement changed. Reload it before matching.")
    require_capability_revision(
        connection, project_id, fields["capability_id"], fields["capability_revision"],
    )
    candidate_id = str(uuid4())
    connection.execute(
        """
        INSERT INTO fit_gap_candidates
        (project_id, id, requirement_id, requirement_revision, capability_id, capability_revision, origin, similarity, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(project_id, requirement_id, requirement_revision, capability_id, capability_revision) DO NOTHING
        """,
        (
            project_id, candidate_id, requirement_id, fields["revision"], fields["capability_id"],
            fields["capability_revision"], origin, similarity, now(),
        ),
    )
    return dict(connection.execute(
        """
        SELECT * FROM fit_gap_candidates WHERE project_id = ? AND requirement_id = ? AND requirement_revision = ?
            AND capability_id = ? AND capability_revision = ?
        """,
        (project_id, requirement_id, fields["revision"], fields["capability_id"], fields["capability_revision"]),
    ).fetchone())


def suggest_candidates(connection, project_id, requirement_id, revision):
    require_project(connection, project_id, active=True)
    requirement = _requirement_identity(connection, project_id, requirement_id)
    if requirement["revision"] != revision:
        raise RecordConflict("stale_revision", "The requirement changed. Reload it before matching.")
    requirement_revision = connection.execute(
        """
        SELECT statement FROM requirement_revisions
        WHERE project_id = ? AND requirement_id = ? AND revision = ?
        """,
        (project_id, requirement_id, revision),
    ).fetchone()
    words = set(TOKEN.findall(requirement_revision["statement"].casefold()))
    suggestions = []
    for capability in connection.execute(
        """
        SELECT capability.*
        FROM capability_revisions AS capability
        JOIN capabilities AS identity ON identity.project_id = capability.project_id
            AND identity.id = capability.capability_id AND identity.revision = capability.revision
        JOIN source_revisions AS provenance
            ON provenance.project_id = capability.project_id AND provenance.id = capability.source_revision_id
        JOIN sources AS source ON source.project_id = provenance.project_id AND source.id = provenance.source_id
            AND source.revision = provenance.revision AND source.status = 'ACTIVE'
        WHERE capability.project_id = ? AND capability.validity = 'ACTIVE'
            AND capability.verification_state = 'VERIFIED'
        ORDER BY capability.capability_id
        """,
        (project_id,),
    ):
        overlap = words & set(TOKEN.findall(
            f"{capability['product']} {capability['module']} {capability['statement']}".casefold()
        ))
        similarity = len(overlap) / max(1, len(words))
        if similarity <= 0:
            continue
        suggestions.append(create_candidate(
            connection, project_id, requirement_id,
            {"revision": revision, "capability_id": capability["capability_id"],
             "capability_revision": capability["revision"]},
            origin="RULE", similarity=round(similarity, 6),
        ))
    return suggestions


def list_reviews(connection, project_id, requirement_id, limit, offset):
    _requirement_identity(connection, project_id, requirement_id)
    return [_serialize_review(connection, row) for row in connection.execute(
        """
        SELECT * FROM fit_gap_reviews
        WHERE project_id = ? AND requirement_id = ?
        ORDER BY review_sequence DESC LIMIT ? OFFSET ?
        """,
        (project_id, requirement_id, limit, offset),
    )]


def _serialize_review(connection, row):
    record = dict(row)
    record.pop("review_sequence")
    record["critical_blocker"] = bool(record["critical_blocker"])
    record["candidate_ids"] = [item[0] for item in connection.execute(
        "SELECT candidate_id FROM fit_gap_review_candidates WHERE project_id = ? AND review_id = ? ORDER BY candidate_id",
        (row["project_id"], row["id"]),
    )]
    invalidation = connection.execute(
        "SELECT reason, created_at FROM fit_gap_invalidations WHERE project_id = ? AND review_id = ?",
        (row["project_id"], row["id"]),
    ).fetchone()
    record["invalidated_at"] = invalidation["created_at"] if invalidation else None
    record["invalidated_reason"] = invalidation["reason"] if invalidation else None
    return record


def create_review(connection, project_id, requirement_id, fields):
    require_project(connection, project_id, active=True)
    requirement = _requirement_identity(connection, project_id, requirement_id)
    if requirement["revision"] != fields["revision"]:
        raise RecordConflict("stale_revision", "The requirement changed. Reload it before reviewing.")
    candidates = [_candidate(connection, project_id, candidate_id) for candidate_id in fields["candidate_ids"]]
    for candidate in candidates:
        if candidate["requirement_id"] != requirement_id or candidate["requirement_revision"] != fields["revision"]:
            raise RecordNotFound("Candidate not found in this requirement revision")
    if fields["status"] == "APPROVED":
        evidence_ids = connection.execute(
            """
            SELECT evidence_id FROM requirement_evidence
            WHERE project_id = ? AND requirement_id = ? AND requirement_revision = ?
            """,
            (project_id, requirement_id, fields["revision"]),
        ).fetchall()
        if not evidence_ids:
            raise RecordConflict("missing_evidence", "Select current requirement evidence before approving.")
        for evidence_id in evidence_ids:
            require_evidence(connection, project_id, evidence_id[0], active=True, current=True)
        if fields["category"] in {"STANDARD", "CONFIGURATION", "INTEGRATION", "CUSTOMIZATION"}:
            if not candidates:
                raise RecordConflict("missing_capability", "Select an eligible capability for this category.")
        for candidate in candidates:
            require_capability_revision(
                connection, project_id, candidate["capability_id"], candidate["capability_revision"], eligible=True,
            )
    if fields["previous_review_id"] is not None:
        previous = connection.execute(
            "SELECT id FROM fit_gap_reviews WHERE project_id = ? AND requirement_id = ? AND id = ?",
            (project_id, requirement_id, fields["previous_review_id"]),
        ).fetchone()
        if previous is None:
            raise RecordNotFound("Previous review not found")
    latest = _latest_review(connection, project_id, requirement_id)
    if fields["previous_review_id"] != (latest["id"] if latest else None):
        raise RecordConflict("stale_review", "The review changed. Reload it before reviewing.")
    review_sequence = latest["review_sequence"] + 1 if latest else 1
    review_id = str(uuid4())
    timestamp = now()
    connection.execute(
        """
        INSERT INTO fit_gap_reviews (
            project_id, id, requirement_id, requirement_revision, previous_review_id, status, category, reviewer,
            rationale, assumptions, constraints, critical_blocker, created_at, review_sequence
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (project_id, review_id, requirement_id, fields["revision"], fields["previous_review_id"], fields["status"],
         fields["category"], fields["reviewer"], fields["rationale"], fields["assumptions"], fields["constraints"],
         fields["critical_blocker"], timestamp, review_sequence),
    )
    connection.executemany(
        """
        INSERT INTO fit_gap_review_candidates
        (project_id, requirement_id, requirement_revision, review_id, candidate_id)
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            (project_id, requirement_id, fields["revision"], review_id, candidate_id)
            for candidate_id in dict.fromkeys(fields["candidate_ids"])
        ),
    )
    return _serialize_review(connection, connection.execute(
        "SELECT * FROM fit_gap_reviews WHERE project_id = ? AND id = ?", (project_id, review_id)
    ).fetchone())


def _latest_review(connection, project_id, requirement_id):
    return connection.execute(
        """
        SELECT * FROM fit_gap_reviews
        WHERE project_id = ? AND requirement_id = ?
        ORDER BY review_sequence DESC LIMIT 1
        """,
        (project_id, requirement_id),
    ).fetchone()


def _effective_review(connection, requirement):
    review = _latest_review(connection, requirement["project_id"], requirement["id"])
    if review is None:
        return None, "DRAFT", "UNKNOWN"
    recorded_review = _serialize_review(connection, review)
    if review["requirement_revision"] != requirement["revision"] or recorded_review["invalidated_reason"]:
        return recorded_review, "STALE", "UNKNOWN"
    category = review["category"] if review["status"] == "APPROVED" else "UNKNOWN"
    return recorded_review, review["status"], category


def matrix(connection, project_id):
    require_project(connection, project_id)
    rows = []
    counts = {category: 0 for category in CATEGORIES}
    numerator = denominator = blockers = 0
    for requirement in connection.execute(
        "SELECT * FROM requirements WHERE project_id = ? ORDER BY sequence", (project_id,)
    ):
        current = require_requirement(connection, project_id, requirement["id"])
        review, state, category = _effective_review(connection, requirement)
        if current["current_revision"]["in_scope"]:
            denominator += 1
            if category in {"STANDARD", "CONFIGURATION"} and state == "APPROVED":
                numerator += 1
            counts[category] += 1
            if review and state == "APPROVED" and review["critical_blocker"]:
                blockers += 1
        rows.append({
            "requirement": current, "review": review, "effective_category": category, "review_state": state,
        })
    return {
        "summary": {
            "numerator": numerator, "denominator": denominator,
            "coverage": numerator / denominator if denominator else None,
            "category_counts": counts, "critical_blockers": blockers,
        },
        "rows": rows,
    }
