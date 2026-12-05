from hashlib import sha256
import json
from uuid import uuid4

from core import discovery, fit_gap, maturity, projects, report_formats, requirements, scenarios
from core.localization import ENGLISH_LOCALE
from core.projects import RecordConflict, RecordNotFound


def _source_provenance(connection, project_id, revision_id):
    revision = discovery.require_source_revision_id(connection, project_id, revision_id)
    source = discovery.require_source(connection, project_id, revision["source_id"])
    return {
        **{key: value for key, value in revision.items() if key != "content"},
        "source_status": source["status"],
        "current_revision": source["current_revision"]["revision"],
    }


def _snapshot(connection, project_id, references, risks):
    project = dict(projects.require_project(connection, project_id))
    customer_id = project["customer_id"]
    customer = dict(projects.require_customer(connection, customer_id)) if customer_id else None
    stakeholders = [dict(item) for item in projects.list_stakeholders(connection, project_id, -1, 0, True)]
    assessment = maturity.require_assessment(connection, project_id, references["assessment_id"])["current_revision"]
    scenario = scenarios.require_scenario(connection, project_id, references["scenario_id"])["current_revision"]
    if assessment["revision"] != references["assessment_revision"] or scenario["revision"] != references["scenario_revision"]:
        raise RecordConflict("stale_revision", "Select current assessment and scenario revisions")
    rubric = maturity.require_rubric(connection, project_id, assessment["rubric_version"])
    matrix = fit_gap.matrix(connection, project_id)
    evidence_ids = {identifier for answer in assessment["answers"].values() for identifier in answer.get("evidence_ids", [])}
    capabilities = {}
    sources = {}
    for row in matrix["rows"]:
        requirement = row["requirement"]
        evidence_ids.update(requirement["current_revision"]["evidence_ids"])
        review = row["review"]
        if review is None:
            continue
        if review["requirement_revision"] != requirement["current_revision"]["revision"]:
            row["reviewed_requirement"] = next(
                revision for revision in requirements.list_requirement_revisions(connection, project_id, requirement["id"], -1, 0)
                if revision["revision"] == review["requirement_revision"]
            )
            evidence_ids.update(row["reviewed_requirement"]["evidence_ids"])
        selected = set(review["candidate_ids"])
        candidates = fit_gap.list_candidates(connection, project_id, requirement["id"], review["requirement_revision"])
        row["reviewed_candidates"] = [candidate for candidate in candidates if candidate["id"] in selected]
        for candidate in row["reviewed_candidates"]:
            identifier = candidate["capability_id"]
            version = candidate["capability_revision"]
            capability = requirements.require_capability_revision(connection, project_id, identifier, version)
            capabilities[f"{identifier}/{version}"] = capability
            revision_id = capability["source_revision_id"]
            sources[revision_id] = _source_provenance(connection, project_id, revision_id)

    evidence = {}
    for identifier in sorted(evidence_ids):
        snippet = discovery.require_evidence(connection, project_id, identifier)
        revision_id = snippet["source_revision_id"]
        sources[revision_id] = _source_provenance(connection, project_id, revision_id)
        evidence[identifier] = snippet
    return {
        "project": project, "customer": customer, "stakeholders": stakeholders,
        "assessment": assessment, "rubric": rubric, "scenario": scenario, "fit_gap": matrix,
        "evidence": evidence, "sources": sources, "capabilities": capabilities, "risks": risks,
    }


def _serialize(snapshot):
    return json.dumps(snapshot, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _require(connection, project_id, identifier):
    row = connection.execute(
        "SELECT * FROM report_exports WHERE project_id = ? AND id = ?", (project_id, identifier),
    ).fetchone()
    if row is None:
        raise RecordNotFound("Report export not found")
    return dict(row)


def _metadata(connection, record, *, verify_freshness=False):
    metadata = {key: value for key, value in record.items() if key != "snapshot_json"}
    metadata["files"] = [dict(row) for row in connection.execute(
        """SELECT format, sha256, length(content) AS byte_count FROM report_files
           WHERE project_id = ? AND export_id = ? ORDER BY format""",
        (record["project_id"], record["id"]),
    )]
    if verify_freshness and metadata["status"] == "DRAFT" and not _fresh(connection, record):
        metadata["status"] = "STALE"
    return metadata


def _assessment_evidence_is_current(snapshot):
    for answer in snapshot["assessment"]["answers"].values():
        for identifier in answer.get("evidence_ids", []):
            snippet = snapshot["evidence"][identifier]
            source = snapshot["sources"][snippet["source_revision_id"]]
            if snippet["status"] != "ACTIVE" or source["source_status"] != "ACTIVE":
                return False
            if source["revision"] != source["current_revision"]:
                return False
    return True


def _fresh(connection, record):
    saved = json.loads(record["snapshot_json"])
    saved.pop("export_locale", None)
    if not _assessment_evidence_is_current(saved):
        return False
    try:
        current = _snapshot(connection, record["project_id"], record, saved["risks"])
    except RecordConflict:
        return False
    return _serialize(current) == _serialize(saved)


def _insert(connection, record, *, artifact_status=None):
    connection.execute(
        """INSERT INTO report_exports
           (project_id, id, series_id, version, status, created_at, assessment_id, assessment_revision,
            scenario_id, scenario_revision, reviewer, reason, snapshot_json)
           VALUES (:project_id, :id, :series_id, :version, :status, :created_at, :assessment_id,
                   :assessment_revision, :scenario_id, :scenario_revision, :reviewer, :reason, :snapshot_json)""",
        record,
    )
    snapshot = json.loads(record["snapshot_json"])
    presentation = {**record, "status": artifact_status or record["status"]}
    for format_name, payload in report_formats.render(
        snapshot, presentation, locale=snapshot.get("export_locale", ENGLISH_LOCALE),
    ).items():
        connection.execute(
            "INSERT INTO report_files (project_id, export_id, format, content, sha256) VALUES (?, ?, ?, ?, ?)",
            (record["project_id"], record["id"], format_name, payload, sha256(payload).hexdigest()),
        )
    return _metadata(connection, presentation)


def create_export(connection, project_id, references, risks, *, locale=ENGLISH_LOCALE):
    projects.require_project(connection, project_id, active=True)
    snapshot = _snapshot(connection, project_id, references, risks)
    if locale != ENGLISH_LOCALE:
        snapshot["export_locale"] = locale
    identifier = str(uuid4())
    return _insert(connection, {
        **references, "project_id": project_id, "id": identifier, "series_id": identifier, "version": 1,
        "status": "DRAFT", "created_at": projects.now(), "reviewer": None, "reason": None,
        "snapshot_json": _serialize(snapshot),
    }, artifact_status="DRAFT" if _assessment_evidence_is_current(snapshot) else "STALE")


def approve_export(connection, project_id, identifier, reviewer, reason):
    projects.require_project(connection, project_id, active=True)
    record = _require(connection, project_id, identifier)
    approved = connection.execute(
        "SELECT 1 FROM report_exports WHERE project_id = ? AND series_id = ? AND version = 2",
        (project_id, record["series_id"]),
    ).fetchone()
    if record["status"] != "DRAFT" or approved is not None:
        raise RecordConflict("already_approved", "This report series already has an approval")
    if not _fresh(connection, record):
        raise RecordConflict("stale_report", "Report inputs changed. Generate a new draft before approval")
    return _insert(connection, {
        **record, "id": str(uuid4()), "version": 2, "status": "APPROVED",
        "created_at": projects.now(), "reviewer": reviewer, "reason": reason,
    })


def get_export(connection, project_id, identifier):
    return _metadata(connection, _require(connection, project_id, identifier), verify_freshness=True)


def list_exports(connection, project_id, limit, offset):
    projects.require_project(connection, project_id)
    return [
        _metadata(connection, dict(row), verify_freshness=True) for row in connection.execute(
            "SELECT * FROM report_exports WHERE project_id = ? ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
            (project_id, limit, offset),
        )
    ]


def get_file(connection, project_id, identifier, format_name):
    record = connection.execute(
        "SELECT content FROM report_files WHERE project_id = ? AND export_id = ? AND format = ?",
        (project_id, identifier, format_name),
    ).fetchone()
    if record is None:
        raise RecordNotFound("Report file not found")
    return record["content"]
