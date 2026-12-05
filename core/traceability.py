from collections import defaultdict, deque
import sqlite3
from uuid import uuid4

from core.projects import RecordConflict, RecordNotFound, now, require_project


_TRACE_CONFLICTS = {
    "stale_trace_endpoint": "Select current requirement revisions with current evidence.",
    "duplicate_trace_link": "This trace link already exists for these revisions.",
    "trace_cycle": "This trace link would create a cycle.",
}


def _node(row, project_status):
    return {
        "id": row["id"],
        "uid": f"REQ-{row['sequence']:04d}",
        "revision": row["revision"],
        "title": row["statement"],
        "status": project_status,
        "scope": "IN_SCOPE" if row["in_scope"] else "OUT_OF_SCOPE",
        "provenance_status": row["provenance_status"],
    }


def graph(connection, project_id):
    project = require_project(connection, project_id)
    nodes = [_node(row, project["status"]) for row in connection.execute(
        "SELECT * FROM trace_requirement_state WHERE project_id = ? ORDER BY sequence", (project_id,),
    )]
    edges = [dict(row) for row in connection.execute(
        """
        SELECT id, source_requirement_id, source_revision, target_requirement_id, target_revision,
               relation, created_at, status
        FROM trace_edge_state WHERE project_id = ?
        ORDER BY source_requirement_id, target_requirement_id, relation, source_revision, target_revision
        """,
        (project_id,),
    )]
    return {"nodes": nodes, "edges": edges}


def create_edge(connection, project_id, fields):
    require_project(connection, project_id, active=True)
    source = fields["source_requirement_id"]
    target = fields["target_requirement_id"]
    for requirement_id in (source, target):
        if connection.execute(
            "SELECT 1 FROM requirements WHERE project_id = ? AND id = ?", (project_id, requirement_id),
        ).fetchone() is None:
            raise RecordNotFound("Requirement not found")

    edge = {**fields, "id": str(uuid4()), "created_at": now()}
    try:
        connection.execute(
            """
            INSERT INTO trace_edges (
                project_id, id, source_requirement_id, source_revision, target_requirement_id, target_revision,
                relation, created_at
            ) VALUES (
                :project_id, :id, :source_requirement_id, :source_revision, :target_requirement_id, :target_revision,
                :relation, :created_at
            )
            """,
            {**edge, "project_id": project_id},
        )
    except sqlite3.IntegrityError as error:
        code = str(error)
        if error.sqlite_errorcode != sqlite3.SQLITE_CONSTRAINT_TRIGGER or code not in _TRACE_CONFLICTS:
            raise
        raise RecordConflict(code, _TRACE_CONFLICTS[code]) from error
    return {**edge, "status": "ACTIVE"}


def impact(connection, project_id, requirement_id):
    project = require_project(connection, project_id)
    head = connection.execute(
        "SELECT revision FROM requirements WHERE project_id = ? AND id = ?", (project_id, requirement_id),
    ).fetchone()
    if head is None:
        raise RecordNotFound("Requirement not found")

    dependents = defaultdict(list)
    for target, source in connection.execute(
        "SELECT DISTINCT target_requirement_id, source_requirement_id FROM trace_edges WHERE project_id = ?",
        (project_id,),
    ):
        dependents[target].append(source)

    distances = {requirement_id: 0}
    pending = deque([requirement_id])
    while pending:
        target = pending.popleft()
        for source in dependents[target]:
            if source not in distances:
                distances[source] = distances[target] + 1
                pending.append(source)

    distances.pop(requirement_id)
    impacted = [{**_node(row, project["status"]), "distance": distances[row["id"]]} for row in connection.execute(
        "SELECT * FROM trace_requirement_state WHERE project_id = ?", (project_id,),
    ) if row["id"] in distances]
    impacted.sort(key=lambda node: (node["distance"], node["id"]))
    return {"requirement_id": requirement_id, "revision": head["revision"], "impacted": impacted}
