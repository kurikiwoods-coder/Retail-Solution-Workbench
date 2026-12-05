from contextlib import contextmanager
from hashlib import sha256
from html import escape
import json
import re
from textwrap import wrap

from core import discovery
from core.export_text import process_kind
from core.localization import ENGLISH_LOCALE
from core.projects import RecordConflict, RecordNotFound, now, require_project


KINDS = ("AS_IS", "TO_BE")
MAX_NODES = 32
MAX_EDGES = 64
MAX_NODE_REFERENCES = 10
LABEL_LIMIT = 100
NODE_ID_PATTERN = r"^[A-Za-z0-9_-]{1,40}$"
_NODE_ID = re.compile(NODE_ID_PATTERN)
_SELECT_REVISION = """
    SELECT record.snapshot_json, record.sha256, record.diagram_sha256, record.created_at,
           CASE
           WHEN EXISTS (
                SELECT 1 FROM process_revision_evidence AS link
                JOIN evidence_snippets AS evidence ON evidence.project_id = link.project_id AND evidence.id = link.evidence_id
                JOIN source_revisions AS provenance ON provenance.project_id = evidence.project_id
                    AND provenance.id = evidence.source_revision_id
                JOIN sources AS source ON source.project_id = provenance.project_id AND source.id = provenance.source_id
                WHERE link.project_id = record.project_id AND link.kind = record.kind AND link.process_revision = record.revision
                    AND (evidence.status <> 'ACTIVE' OR source.status <> 'ACTIVE' OR source.revision <> provenance.revision)
           ) OR EXISTS (
                SELECT 1 FROM process_revision_requirements AS link
                JOIN trace_requirement_state AS requirement ON requirement.project_id = link.project_id
                    AND requirement.id = link.requirement_id
                WHERE link.project_id = record.project_id AND link.kind = record.kind AND link.process_revision = record.revision
                    AND (requirement.revision <> link.requirement_revision OR requirement.provenance_status <> 'CURRENT')
           ) THEN 'STALE'
           WHEN EXISTS (
                SELECT 1 FROM process_revisions AS newer
                WHERE newer.project_id = record.project_id AND newer.kind = record.kind AND newer.revision > record.revision
           ) THEN 'SUPERSEDED'
           ELSE 'CURRENT' END AS status
    FROM process_revisions AS record WHERE record.project_id = ? AND record.kind = ?
"""


def _bad_graph(message):
    return RecordConflict("invalid_process_graph", message)


def _label(value, *, optional=False):
    value = value.strip()
    if (not optional and not value) or len(value) > LABEL_LIMIT or not all(character.isprintable() for character in value):
        raise _bad_graph("Use a printable label of up to 100 characters.")
    return value


def _edges(values, node_ids):
    seen = set()
    results = []
    for edge in values:
        source, target = edge["source"], edge["target"]
        if source not in node_ids or target not in node_ids or source == target:
            raise _bad_graph("Each connection must join two distinct steps in this process.")
        if (source, target) in seen:
            raise _bad_graph("Use one connection in each direction between the same steps.")
        seen.add((source, target))
        results.append({"source": source, "target": target, "label": _label(edge.get("label", ""), optional=True)})
    return results


def _graph(title, nodes, edges):
    if not 1 <= len(nodes) <= MAX_NODES or len(edges) > MAX_EDGES:
        raise _bad_graph("Use 1 to 32 steps and at most 64 connections.")
    identifiers = set()
    evidence_ids = {}
    requirements = {}
    normalized = []
    for item in nodes:
        identifier = item["id"]
        if not _NODE_ID.fullmatch(identifier) or identifier in identifiers:
            raise _bad_graph("Give each step a unique identifier.")
        identifiers.add(identifier)
        label = _label(item["label"])
        evidence = list(dict.fromkeys(item.get("evidence_ids", [])))
        pins = item.get("requirements", [])
        if len(evidence) > MAX_NODE_REFERENCES or len(pins) > MAX_NODE_REFERENCES:
            raise _bad_graph("A step can have at most 10 references of each type.")
        evidence_ids.update(dict.fromkeys(evidence))
        pinned = {}
        for pin in pins:
            key, revision = pin["requirement_id"], pin["revision"]
            if requirements.setdefault(key, revision) != revision:
                raise _bad_graph("Use one revision per requirement across the process.")
            pinned[key] = revision
        normalized.append({"id": identifier, "label": label, "evidence_ids": evidence, "requirements": _pins(pinned)})
    return {
        "title": _label(title), "nodes": normalized, "edges": _edges(edges, identifiers),
        "evidence_ids": list(evidence_ids), "requirements": _pins(requirements),
    }


def _pins(pins):
    return [{"requirement_id": key, "revision": revision} for key, revision in pins.items()]


def _validate_references(connection, project_id, graph):
    for evidence_id in graph["evidence_ids"]:
        discovery.require_evidence(connection, project_id, evidence_id, current=True)
    for pin in graph["requirements"]:
        requirement = connection.execute("""
            SELECT revision, provenance_status FROM trace_requirement_state WHERE project_id = ? AND id = ?
        """, (project_id, pin["requirement_id"])).fetchone()
        if requirement is None:
            raise RecordNotFound("Requirement not found")
        if requirement["revision"] != pin["revision"] or requirement["provenance_status"] != "CURRENT":
            raise RecordConflict("stale_revision", "Select a current requirement revision with current evidence.")


@contextmanager
def _revision_savepoint(connection):
    connection.execute("SAVEPOINT process_revision")
    try:
        yield
    except BaseException:
        connection.execute("ROLLBACK TO process_revision")
        raise
    finally:
        connection.execute("RELEASE process_revision")


def create_revision(connection, project_id, kind, expected_revision, fields):
    require_project(connection, project_id, active=True)
    if kind not in KINDS:
        raise _bad_graph("Select AS_IS or TO_BE.")
    head = connection.execute("""
        SELECT coalesce(max(revision), 0) FROM process_revisions WHERE project_id = ? AND kind = ?
    """, (project_id, kind)).fetchone()[0]
    if expected_revision != head:
        raise RecordConflict("stale_revision", "The process changed. Reload it before saving.")
    revision = head + 1
    graph = _graph(fields["title"], fields["nodes"], fields["edges"])
    _validate_references(connection, project_id, graph)
    snapshot = {"kind": kind, "revision": revision, **graph}
    canonical = json.dumps(snapshot, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    diagram = render_diagram(snapshot)
    digest = sha256(canonical.encode("utf-8")).hexdigest()
    diagram_digest = sha256(diagram).hexdigest()
    timestamp = now()
    key = (project_id, kind, revision)
    with _revision_savepoint(connection):
        connection.executemany("INSERT INTO process_revision_evidence VALUES (?, ?, ?, ?)",
                               ((*key, evidence_id) for evidence_id in graph["evidence_ids"]))
        connection.executemany("INSERT INTO process_revision_requirements VALUES (?, ?, ?, ?, ?)",
                               ((*key, pin["requirement_id"], pin["revision"]) for pin in graph["requirements"]))
        connection.execute("INSERT INTO process_revisions VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                           (*key, canonical, digest, diagram, diagram_digest, timestamp))
    return {**snapshot, "sha256": digest, "diagram_sha256": diagram_digest, "created_at": timestamp, "status": "CURRENT"}


def _record(row):
    record = dict(row)
    return {**json.loads(record.pop("snapshot_json")), **record}


def require_revision(connection, project_id, kind, revision):
    row = connection.execute(_SELECT_REVISION + " AND record.revision = ?", (project_id, kind, revision)).fetchone()
    if row is None:
        raise RecordNotFound("Process revision not found")
    return _record(row)


def list_revisions(connection, project_id, kind, limit, offset):
    require_project(connection, project_id)
    return [_record(row) for row in connection.execute(
        _SELECT_REVISION + " ORDER BY record.revision DESC LIMIT ? OFFSET ?", (project_id, kind, limit, offset),
    )]


def assert_fresh(connection, project_id, kind, revision):
    record = require_revision(connection, project_id, kind, revision)
    if record["status"] != "CURRENT":
        raise RecordConflict("stale_process_revision", "Select the current process revision with current references.")
    return record


def get_diagram(connection, project_id, kind, revision):
    row = connection.execute("""
        SELECT diagram FROM process_revisions WHERE project_id = ? AND kind = ? AND revision = ?
    """, (project_id, kind, revision)).fetchone()
    if row is None:
        raise RecordNotFound("Process revision not found")
    return row["diagram"]


def _glyph_width_em(character):
    if character == " ":
        return 0.5
    if character in "abcdefghijklnopqrstuvxyz0123456789":
        return 0.9
    return 1.25


def _text_lines(text, left, baseline, size, available_width):
    if not text:
        return []
    width_em = available_width / size
    if sum(map(_glyph_width_em, text)) <= width_em:
        lines = [text]
    else:
        columns = max(1, int(width_em / 1.25))
        lines = wrap(text, width=columns, drop_whitespace=False, break_on_hyphens=False)
    return [
        f'<text x="{left}" y="{baseline + row * (size + 4)}" font-size="{size}">'
        f'{escape(line)}</text>'
        for row, line in enumerate(lines)
    ]


def render_diagram(record, *, locale=ENGLISH_LOCALE):
    nodes, edges = record["nodes"], record["edges"]
    canvas_width = 650 + len(edges) * 10
    sidebar_left = canvas_width - 232
    card_right = 344
    node_indices = {node["id"]: index for index, node in enumerate(nodes)}
    heading = _text_lines(record["title"], 24, 71, 20, canvas_width - 48)
    top = 100 + (len(heading) - 1) * 24
    definition = f"diagram-{record['kind'].lower()}-{record['revision']}"
    sidebar = []
    lines = []
    cards = []
    sidebar_top = top + 39
    incident = {identifier: [] for identifier in node_indices}
    for edge_index, edge in enumerate(edges):
        incident[edge["source"]].append(edge_index)
        incident[edge["target"]].append(edge_index)
    node_positions = {}
    for index, node in enumerate(nodes):
        identifier = node["id"]
        labels = _text_lines(node["label"], 39, top + 43, 14, card_right - 39 - 15)
        height = max(76, len(incident[identifier]) * 5 + 24, 43 + len(labels) * 18)
        node_positions[identifier] = (top, height)
        cards.extend((f'<rect x="24" y="{top}" width="{card_right - 24}" height="{height}" rx="12" fill="#ffffff" stroke="#b5c6db"/>',
                      f'<text x="39" y="{top + 21}" font-size="12" fill="#465975">{index + 1}</text>'))
        cards.extend(labels)
        top += height + 18
    for index, edge in enumerate(edges):
        source, target = edge["source"], edge["target"]
        start = node_positions[source][0] + 13 + 5 * incident[source].index(index)
        end = node_positions[target][0] + 13 + 5 * incident[target].index(index)
        lane = 365 + index * 10
        description = f"{node_indices[source] + 1} → {node_indices[target] + 1}"
        lines.append(f'<path d="M{card_right} {start} H{lane} V{end} H{card_right + 2}" marker-end="url(#{definition}-arrow)">'
                     f'<title>{description}</title></path>')
        sidebar.append(f'<text x="{sidebar_left}" y="{sidebar_top}" font-size="13" font-weight="600">{description}</text>')
        labels = _text_lines(edge["label"], sidebar_left, sidebar_top + 19, 12, canvas_width - sidebar_left - 24)
        sidebar.extend(labels)
        sidebar_top += 25 + len(labels) * 16
    canvas_height = max(top, sidebar_top + 12) + 12
    title = f"{process_kind(locale, record['kind'])} · v{record['revision']}"
    language = "" if locale == ENGLISH_LOCALE else f' xml:lang="{locale}"'
    elements = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{canvas_width}" height="{canvas_height}" '
        f'viewBox="0 0 {canvas_width} {canvas_height}" role="img" aria-labelledby="{definition}-title"{language}>',
        f'<title id="{definition}-title">{escape(title + " " + record["title"])}</title>',
        f'<defs><marker id="{definition}-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">'
        '<path d="M0 0 L8 4 L0 8 Z" fill="#37587d"/></marker></defs>',
        f'<rect width="{canvas_width}" height="{canvas_height}" fill="#f3f7fc"/>',
        '<g font-family="Segoe UI, Microsoft YaHei, sans-serif" fill="#16253a">',
        f'<text x="24" y="36" font-size="14" font-weight="600" fill="#37587d">{escape(title)}</text>',
        *heading, *cards, '<g stroke="#37587d" stroke-width="1.25" fill="none">', *lines, '</g>', *sidebar, '</g>', '</svg>',
    ]
    return ("\n".join(elements) + "\n").encode("utf-8")
