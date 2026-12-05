from hashlib import sha256
import json
from uuid import uuid4

from core import discovery, fit_gap, processes, projects, requirements, solution_formats
from core.localization import ENGLISH_LOCALE
from core.projects import RecordConflict, RecordNotFound


_FIT_CATEGORIES = {"STANDARD", "CONFIGURATION", "INTEGRATION", "CUSTOMIZATION"}


def _require(connection, project_id, proposal_id):
    proposal = connection.execute(
        "SELECT * FROM solution_proposals WHERE project_id = ? AND id = ?", (project_id, proposal_id),
    ).fetchone()
    if proposal is None:
        raise RecordNotFound("Proposal not found")
    return dict(proposal)


def _evidence(connection, project_id, identifier):
    evidence = discovery.require_evidence(connection, project_id, identifier, current=True)
    source = discovery.require_source_revision_id(connection, project_id, evidence["source_revision_id"], current=True)
    return {**evidence, "title": source["title"], "revision": source["revision"]}


def _collect_option(connection, project_id, option, evidence):
    requirement_pins, capability_pins = [], []
    for ref in option["requirements"]:
        identity = requirements.require_requirement(connection, project_id, ref["id"])
        current = identity["current_revision"]
        if current["revision"] != ref["revision"] or (option["selected"] and not current["in_scope"]):
            raise RecordConflict("stale_requirement", "Select a current in-scope requirement for the proposed option.")
        requirement_pins.append({"id": ref["id"], "uid": identity["uid"], **current})
        evidence.update(current["evidence_ids"])
    evidence.update(option["evidence_ids"])
    for ref in option["capabilities"]:
        capability = requirements.require_capability_revision(
            connection, project_id, ref["id"], ref["revision"], eligible=True,
        )
        capability_pins.append({"id": ref["id"], "revision": ref["revision"], **capability})
    return {**option, "requirements": requirement_pins, "capabilities": capability_pins}


def _validate_option_approvals(connection, project_id, option):
    if not option["capabilities"]:
        return []
    endorsements = {}
    for requirement in option["requirements"]:
        (current,) = fit_gap.list_reviews(connection, project_id, requirement["id"], 1, 0) or (None,)
        if (current is None or current["status"] != "APPROVED" or current["invalidated_reason"]
                or current["requirement_revision"] != requirement["revision"]
                or current["category"] not in _FIT_CATEGORIES or current["critical_blocker"]):
            continue
        for candidate in fit_gap.list_candidates(connection, project_id, requirement["id"], requirement["revision"]):
            if candidate["id"] in current["candidate_ids"]:
                key = (candidate["capability_id"], candidate["capability_revision"])
                endorsements.setdefault(key, []).append(current["id"])
    reviews = []
    for capability in option["capabilities"]:
        relevant = endorsements.get((capability["id"], capability["revision"]))
        if not relevant:
            raise RecordConflict("missing_fit_gap_approval", "Every proposed capability needs a current human Fit-Gap approval.")
        reviews.extend(relevant)
    return sorted(set(reviews))


def _snapshot(connection, project_id, fields):
    project = projects.require_project(connection, project_id, active=True)
    diagrams = [processes.assert_fresh(connection, project_id, kind, fields[key]) for kind, key in (
        ("AS_IS", "as_is_revision"), ("TO_BE", "to_be_revision"),
    )]
    evidence_ids = {identifier for graph in diagrams for identifier in graph["evidence_ids"]}
    options = [_collect_option(connection, project_id, option, evidence_ids) for option in fields["options"]]
    for option in options:
        option["review_ids"] = _validate_option_approvals(connection, project_id, option)
    return {
        "input": fields, "project": {"id": project_id, "name": project["name"], "revision": project["revision"]},
        "processes": diagrams, "options": options,
        "evidence": [_evidence(connection, project_id, identifier) for identifier in sorted(evidence_ids)],
        **{section: fields[section] for section in solution_formats.SECTIONS},
    }


def _snapshot_json(snapshot):
    return json.dumps(snapshot, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _is_fresh(connection, record):
    previous = json.loads(record["snapshot"])
    previous.pop("export_locale", None)
    try:
        current = _snapshot(connection, record["project_id"], previous["input"])
    except (RecordConflict, RecordNotFound):
        return False
    return _snapshot_json(previous) == _snapshot_json(current)


def _files(connection, record):
    return [dict(row) for row in connection.execute(
        """
        SELECT format, sha256, length(content) AS byte_count FROM solution_proposal_files
        WHERE project_id = ? AND proposal_id = ? ORDER BY format
        """,
        (record["project_id"], record["id"]),
    )]


def _approved_child_version(connection, project_id, proposal_id):
    child = connection.execute(
        "SELECT version FROM solution_proposals WHERE project_id = ? AND parent_id = ?", (project_id, proposal_id),
    ).fetchone()
    return child["version"] if child else None


def _metadata(connection, record, *, detail=False, fresh=None):
    result = {key: record[key] for key in (
        "id", "version", "status", "parent_id", "title", "as_is_revision", "to_be_revision",
        "reviewer", "rationale", "created_at",
    )}
    result["approved_child_version"] = (
        _approved_child_version(connection, record["project_id"], record["id"]) if record["status"] == "DRAFT" else None
    )
    result["stale"] = not (_is_fresh(connection, record) if fresh is None else fresh)
    if result["stale"] and result["status"] == "DRAFT":
        result["status"] = "STALE"
    result["files"] = _files(connection, record)
    if detail:
        snapshot = json.loads(record["snapshot"])
        result.update({**snapshot["input"], "provenance": snapshot["evidence"]})
    return result


def _store(connection, project_id, snapshot, *, parent_id=None, reviewer=None, rationale=None):
    fields = snapshot["input"]
    identifier = str(uuid4())
    version = connection.execute(
        "SELECT coalesce(max(version), 0) + 1 FROM solution_proposals WHERE project_id = ?", (project_id,),
    ).fetchone()[0]
    status = "APPROVED" if parent_id else "DRAFT"
    record = {
        "project_id": project_id, "id": identifier, "version": version, "status": status,
        "parent_id": parent_id, "title": fields["title"], "as_is_revision": fields["as_is_revision"],
        "to_be_revision": fields["to_be_revision"], "snapshot": _snapshot_json(snapshot), "reviewer": reviewer,
        "rationale": rationale, "created_at": projects.now(),
    }
    locale = snapshot.get("export_locale", ENGLISH_LOCALE)
    if locale == ENGLISH_LOCALE:
        diagrams = {graph["kind"]: processes.get_diagram(connection, project_id, graph["kind"], graph["revision"])
                    for graph in snapshot["processes"]}
    else:
        diagrams = {graph["kind"]: processes.render_diagram(graph, locale=locale) for graph in snapshot["processes"]}
    artifacts = solution_formats.render(record, snapshot, diagrams, locale=locale)
    connection.execute(
        """
        INSERT INTO solution_proposals
        (project_id, id, version, status, parent_id, title, as_is_revision, to_be_revision, snapshot, reviewer,
         rationale, created_at)
        VALUES (:project_id, :id, :version, :status, :parent_id, :title, :as_is_revision, :to_be_revision,
                :snapshot, :reviewer, :rationale, :created_at)
        """, record,
    )
    connection.executemany(
        """
        INSERT INTO solution_proposal_files (project_id, proposal_id, format, sha256, content)
        VALUES (?, ?, ?, ?, ?)
        """,
        [(project_id, identifier, label, sha256(data).hexdigest(), data) for label, data in artifacts.items()],
    )
    return _metadata(connection, record, detail=True, fresh=True)


def create(connection, project_id, fields, *, locale=ENGLISH_LOCALE):
    snapshot = _snapshot(connection, project_id, fields)
    if locale != ENGLISH_LOCALE:
        snapshot["export_locale"] = locale
    return _store(connection, project_id, snapshot)


def approve(connection, project_id, proposal_id, reviewer, rationale):
    projects.require_project(connection, project_id, active=True)
    draft = _require(connection, project_id, proposal_id)
    if draft["status"] != "DRAFT" or _approved_child_version(connection, project_id, proposal_id) is not None:
        raise RecordConflict("already_approved", "This proposal version has already been approved.")
    if not _is_fresh(connection, draft):
        raise RecordConflict("stale_proposal", "Refresh proposal inputs and create a new draft before approving.")
    return _store(connection, project_id, json.loads(draft["snapshot"]),
                  parent_id=proposal_id, reviewer=reviewer, rationale=rationale)


def list_proposals(connection, project_id, limit, offset):
    projects.require_project(connection, project_id)
    return [_metadata(connection, dict(row)) for row in connection.execute(
        "SELECT * FROM solution_proposals WHERE project_id = ? ORDER BY version DESC LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )]


def get_proposal(connection, project_id, proposal_id):
    return _metadata(connection, _require(connection, project_id, proposal_id), detail=True)


def get_file(connection, project_id, proposal_id, format_name):
    row = connection.execute(
        """
        SELECT content FROM solution_proposal_files WHERE project_id = ? AND proposal_id = ? AND format = ?
        """,
        (project_id, proposal_id, format_name),
    ).fetchone()
    if row is None:
        raise RecordNotFound("Proposal file not found")
    return row["content"]
