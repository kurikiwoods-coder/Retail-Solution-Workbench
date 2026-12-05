from collections import defaultdict
from hashlib import sha256
import json
import re
from uuid import uuid4

from core.projects import RecordNotFound, now, require_project


FORMAT_VERSION = "RSW-SDOC-1"
FIELDS = (
    "UID", "TITLE", "STATEMENT", "STATUS", "PROJECT_ID", "REQUIREMENT_UID", "REQUIREMENT_ID",
    "REVISION_ID", "SCOPE", "STATEMENT_JSON", "EVIDENCE_REF", "TRACE_EDGES",
)
ROLES = {"DEPENDS_ON": "DependsOn", "REFINES": "Refines"}
METADATA = "id, version, format_version, sha256, created_at"
SDOC_ESCAPE = str.maketrans({"[": "\\u005b", "]": "\\u005d", "<": "\\u003c", ">": "\\u003e"})
DISPLAY_ESCAPE = str.maketrans({"[": "［", "]": "］", "<": "＜", ">": "＞", "\0": "�"})


def _json(value):
    serialized = json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    return re.sub(r'"(?:[^"\\]|\\.)*"', lambda token: token[0].translate(SDOC_ESCAPE), serialized)


def _record_uid(sequence, revision):
    return f"REQ-{sequence:04d}-v{revision}"


def _evidence(connection, project_id):
    grouped = defaultdict(list)
    for row in connection.execute("""
        SELECT link.requirement_id, link.requirement_revision, evidence.id, evidence.source_revision_id,
               evidence.locator, evidence.sha256
        FROM requirement_evidence AS link
        JOIN evidence_snippets AS evidence
            ON evidence.project_id = link.project_id AND evidence.id = link.evidence_id
        WHERE link.project_id = ?
        ORDER BY link.requirement_id, link.requirement_revision, evidence.id
    """, (project_id,)):
        item = dict(row)
        key = item.pop("requirement_id"), item.pop("requirement_revision")
        grouped[key].append(item)
    return grouped


def _edges(connection, project_id):
    grouped = defaultdict(list)
    for row in connection.execute("""
        SELECT edge.*, target.sequence AS target_sequence
        FROM trace_edge_state AS edge
        JOIN requirements AS target ON target.project_id = edge.project_id AND target.id = edge.target_requirement_id
        WHERE edge.project_id = ?
        ORDER BY edge.source_requirement_id, edge.source_revision, target.sequence, edge.target_revision,
                 edge.relation, edge.id
    """, (project_id,)):
        item = dict(row)
        item.pop("project_id")
        key = item.pop("source_requirement_id"), item.pop("source_revision")
        item["target_uid"] = _record_uid(item.pop("target_sequence"), item["target_revision"])
        grouped[key].append(item)
    return grouped


def render(connection, project_id):
    evidence, edges = _evidence(connection, project_id), _edges(connection, project_id)
    sections = [
        "[DOCUMENT]", "TITLE: Retail Solution Workbench traceability", f"VERSION: {FORMAT_VERSION}",
        "OPTIONS:", "  MARKUP: Text", "", "[GRAMMAR]", "ELEMENTS:", "- TAG: REQUIREMENT", "  FIELDS:",
    ]
    for field in FIELDS:
        sections.extend((f"  - TITLE: {field}", "    TYPE: String", "    REQUIRED: True"))
    sections.append("  RELATIONS:")
    for role in ROLES.values():
        sections.extend(("  - TYPE: Parent", f"    ROLE: {role}"))
    for row in connection.execute("""
        SELECT revision.requirement_id, revision.revision, revision.statement, revision.in_scope,
               requirement.sequence, requirement.revision AS head, state.provenance_status
        FROM requirement_revisions AS revision
        JOIN requirements AS requirement
            ON requirement.project_id = revision.project_id AND requirement.id = revision.requirement_id
        JOIN trace_requirement_state AS state
            ON state.project_id = requirement.project_id AND state.id = requirement.id
        WHERE revision.project_id = ?
        ORDER BY requirement.sequence, revision.revision
    """, (project_id,)):
        key = row["requirement_id"], row["revision"]
        uid = f"REQ-{row['sequence']:04d}"
        statement = " ".join(row["statement"].translate(DISPLAY_ESCAPE).split()) or uid
        active_edges = [edge for edge in edges[key] if edge["status"] == "ACTIVE"]
        values = (
            _record_uid(row["sequence"], row["revision"]), uid, statement,
            row["provenance_status"] if row["revision"] == row["head"] else "SUPERSEDED",
            _json(project_id), uid, _json(row["requirement_id"]), str(row["revision"]),
            "IN_SCOPE" if row["in_scope"] else "OUT_OF_SCOPE",
            _json({"text": row["statement"]}), _json({"evidence": evidence[key]}), _json({"edges": edges[key]}),
        )
        sections.extend(("", "[REQUIREMENT]"))
        sections.extend(f"{field}: {value}" for field, value in zip(FIELDS, values, strict=True))
        if active_edges:
            sections.append("RELATIONS:")
            for edge in active_edges:
                sections.extend(("- TYPE: Parent", f"  VALUE: {edge['target_uid']}", f"  ROLE: {ROLES[edge['relation']]}"))
    return ("\n".join(sections) + "\n").encode("utf-8")


def create_export(connection, project_id):
    require_project(connection, project_id, active=True)
    data = render(connection, project_id)
    version = connection.execute(
        "SELECT coalesce(max(version), 0) + 1 FROM trace_exports WHERE project_id = ?", (project_id,),
    ).fetchone()[0]
    record = (str(uuid4()), version, FORMAT_VERSION, sha256(data).hexdigest(), now())
    connection.execute(
        f"INSERT INTO trace_exports (project_id, {METADATA}, content) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (project_id, *record, data),
    )
    return dict(zip(METADATA.split(", "), record, strict=True))


def list_exports(connection, project_id, limit, offset):
    require_project(connection, project_id)
    return [dict(row) for row in connection.execute(
        f"SELECT {METADATA} FROM trace_exports WHERE project_id = ? ORDER BY version DESC LIMIT ? OFFSET ?",
        (project_id, limit, offset),
    )]


def get_file(connection, project_id, export_id):
    row = connection.execute(
        "SELECT content FROM trace_exports WHERE project_id = ? AND id = ?", (project_id, export_id),
    ).fetchone()
    if row is None:
        raise RecordNotFound("Trace export not found")
    return row["content"]
