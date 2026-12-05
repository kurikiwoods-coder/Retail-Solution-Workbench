import argparse
import json
import os
import platform
import sqlite3
import subprocess
import sys
from contextlib import closing
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory


ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]

from apps.api.config import DATABASE_NAME
from core import reports, trace_exports, traceability
from core.database import connect, inspect_database
from gate1_load_recovery import (
    REQUIREMENTS_PER_PROJECT,
    SAMPLES,
    assert_equal,
    command,
    digest_file,
    files,
    list_and_filter,
    measure,
    request,
    server,
)


def cli(*arguments):
    return json.loads(subprocess.check_output(command(*arguments), cwd=ROOT))


def load_fixtures(database):
    fixtures = []
    with closing(connect(database, "ro")) as connection:
        for project in connection.execute("SELECT id, name FROM projects ORDER BY name"):
            project_id = project["id"]
            requirements = connection.execute(
                "SELECT id FROM requirements WHERE project_id = ? ORDER BY sequence", (project_id,),
            ).fetchall()
            assert_equal(len(requirements), REQUIREMENTS_PER_PROJECT)
            evidence = connection.execute(
                "SELECT id FROM evidence_snippets WHERE project_id = ? ORDER BY id", (project_id,),
            ).fetchall()
            assert_equal(len(evidence), 1)
            historical_report = connection.execute(
                """
                SELECT id, assessment_id, assessment_revision, scenario_id, scenario_revision
                FROM report_exports WHERE project_id = ? ORDER BY created_at DESC, id LIMIT 1
                """,
                (project_id,),
            ).fetchone()
            references = dict(historical_report)
            report_id = references.pop("id")
            report_hashes = dict(connection.execute(
                "SELECT format, sha256 FROM report_files WHERE project_id = ? AND export_id = ?",
                (project_id, report_id),
            ).fetchall())
            assert_equal(sorted(report_hashes), ["csv", "html", "md"])
            fixtures.append({
                "name": project["name"],
                "project_id": project_id,
                "requirements": [row["id"] for row in requirements],
                "evidence_id": evidence[0]["id"],
                "input": {**references, "risks": ["Synthetic restored trace scenario"]},
                "historical_report_id": report_id,
                "historical_report_hashes": report_hashes,
            })
    assert_equal(len(fixtures), 2)
    return fixtures


def verify_report(port, fixture, other, metadata, expected_hashes):
    assert_equal(files(port, fixture, metadata), expected_hashes)
    other_path = f"/projects/{other['project_id']}/exports/{metadata['id']}/files/csv"
    request(port, "GET", other_path, expected=404)


def verify_historical_report(port, fixture, other):
    path = f"/projects/{fixture['project_id']}/exports/{fixture['historical_report_id']}"
    metadata = request(port, "GET", path)
    verify_report(port, fixture, other, metadata, fixture["historical_report_hashes"])


def create_reports(port, fixture, other):
    reports = []
    path = f"/projects/{fixture['project_id']}/exports"
    timing = measure(lambda: reports.append(request(port, "POST", path, data=fixture["input"], expected=201)), 3, 15000)
    latest_report = reports[-1]
    hashes = {item["format"]: item["sha256"] for item in latest_report["files"]}
    verify_report(port, fixture, other, latest_report, hashes)
    return timing, latest_report, hashes


def capture_sql(connection, action):
    statements = []
    connection.set_trace_callback(statements.append)
    try:
        action()
    finally:
        connection.set_trace_callback(None)
    counts = {}
    for statement in statements:
        verb = statement.split(maxsplit=1)[0].upper()
        counts[verb] = counts.get(verb, 0) + 1
    return {"total": len(statements), "by_verb": counts}


def report_query_count(database, fixture):
    references = fixture["input"].copy()
    risks = references.pop("risks")
    with closing(connect(database)) as connection:
        connection.execute("BEGIN IMMEDIATE")
        try:
            return capture_sql(connection, lambda: reports.create_export(
                connection, fixture["project_id"], references, risks,
            ))
        finally:
            connection.rollback()


def packs_and_restores(source, recovery):
    backup_path = recovery / "m06-load.sqlite3"
    destination = recovery / "restored"
    backup = cli("backup", "--data-dir", source, "--destination", backup_path)
    restored = cli("restore", "--source", backup_path, "--data-dir", destination)
    checked = cli("check", "--data-dir", destination)
    checksum = digest_file(backup_path)
    assert_equal(checksum, backup_path.with_suffix(".sqlite3.sha256").read_text(encoding="ascii").strip())
    assert_equal(checksum, backup["sha256"])
    assert_equal(checksum, restored["source_sha256"])
    assert_equal(checksum, digest_file(destination / DATABASE_NAME))
    assert_equal(checked["integrity"], "ok")
    assert_equal(checked["foreign_keys"], "ok")
    return destination, {**checked, "backup_sha256": checksum, "restored_sha256_before_restart": checksum}


def fixture_pairs(fixtures):
    first, second = fixtures
    return (first, second), (second, first)


def write_evidence(result, destination):
    if destination is not None:
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


def trace_path(fixture):
    return f"/projects/{fixture['project_id']}/traceability"


def seed_graph(port, fixture, other):
    path = trace_path(fixture)
    requirement_ids = fixture["requirements"]
    distances = {requirement_ids[0]: 0}
    edges = {}
    for index, source in enumerate(requirement_ids[1:], start=1):
        targets = [(requirement_ids[(index - 1) // 3], "DEPENDS_ON")]
        if index >= 12 and index % 4 == 0:
            targets.append((requirement_ids[(index - 1) // 6], "REFINES"))
        distances[source] = min(distances[target] for target, _ in targets) + 1
        for target, relation in targets:
            payload = {
                "source_requirement_id": source,
                "source_revision": 1,
                "target_requirement_id": target,
                "target_revision": 1,
                "relation": relation,
            }
            edge = request(port, "POST", path, data=payload, expected=201)
            assert_equal(edge["status"], "ACTIVE")
            assert_equal({field: edge[field] for field in payload}, payload)
            edges[edge["id"]] = edge
    request(port, "POST", path, data={
        "source_requirement_id": requirement_ids[-1],
        "source_revision": 1,
        "target_requirement_id": other["requirements"][0],
        "target_revision": 1,
        "relation": "DEPENDS_ON",
    }, expected=404)
    return edges, {identifier: distance for identifier, distance in distances.items() if distance}


def verify_graph(port, fixture, other, edges, distances):
    requirement_ids = fixture["requirements"]
    path = trace_path(fixture)
    graph = request(port, "GET", path)
    assert_equal([node["id"] for node in graph["nodes"]], requirement_ids)
    assert_equal([node["uid"] for node in graph["nodes"]], [
        f"REQ-{sequence:04d}" for sequence in range(1, len(requirement_ids) + 1)
    ])
    assert_equal({edge["id"]: edge for edge in graph["edges"]}, edges)
    impact_path = f"/impact/{requirement_ids[0]}"
    impact = request(port, "GET", path + impact_path)
    assert_equal(impact["requirement_id"], requirement_ids[0])
    assert_equal(impact["revision"], 1)
    assert_equal(len(impact["impacted"]), len(distances))
    assert_equal({node["id"]: node["distance"] for node in impact["impacted"]}, distances)
    request(port, "GET", trace_path(other) + impact_path, expected=404)
    return graph, impact


def verify_trace_export(port, fixture, other, metadata):
    path = f"/exports/{metadata['id']}/file"
    content = request(port, "GET", trace_path(fixture) + path)
    assert_equal(sha256(content).hexdigest(), metadata["sha256"])
    assert_equal(content.count(b"\n[REQUIREMENT]\n"), REQUIREMENTS_PER_PROJECT)
    assert_equal(other["requirements"][0].encode() in content, False)
    request(port, "GET", trace_path(other) + path, expected=404)
    return content


def measure_operations(port, fixture, other, edge_count):
    path = trace_path(fixture)
    impact_path = f"{path}/impact/{fixture['requirements'][0]}"
    timings = {
        "list_matrix_filter": measure(lambda: list_and_filter(port, fixture, other), SAMPLES, 2000),
        "graph": measure(lambda: request(port, "GET", path), SAMPLES, 2000),
        "impact": measure(lambda: request(port, "GET", impact_path), SAMPLES, 2000),
    }
    timings["report"], report, report_hashes = create_reports(port, fixture, other)
    trace_snapshots = []
    timings["sdoc_export"] = measure(lambda: trace_snapshots.append(request(
        port, "POST", trace_path(fixture) + "/exports", data={}, expected=201,
    )), 3, 15000)
    metadata = trace_snapshots[-1]
    assert_equal(metadata["version"], 3)
    assert_equal(metadata["format_version"], trace_exports.FORMAT_VERSION)
    assert_equal(len({snapshot["sha256"] for snapshot in trace_snapshots}), 1)
    export_bytes = verify_trace_export(port, fixture, other, metadata)
    assert_equal(sum(line.startswith(b"  ROLE: ") for line in export_bytes.splitlines()), edge_count)
    verify_historical_report(port, fixture, other)
    return timings, {
        "report": report,
        "report_hashes": report_hashes,
        "trace_export": metadata,
    }


def query_evidence(database, fixture):
    project_id = fixture["project_id"]
    with closing(connect(database, "ro")) as connection:
        counts = {
            "graph": capture_sql(connection, lambda: traceability.graph(connection, project_id)),
            "impact": capture_sql(connection, lambda: traceability.impact(connection, project_id, fixture["requirements"][0])),
            "sdoc_render": capture_sql(connection, lambda: trace_exports.render(connection, project_id)),
        }
        plans = {
            "edges_by_source": connection.execute(
                "EXPLAIN QUERY PLAN SELECT target_requirement_id FROM trace_edges WHERE project_id = ? AND source_requirement_id = ?",
                (project_id, fixture["requirements"][-1]),
            ),
            "edges_by_target": connection.execute(
                "EXPLAIN QUERY PLAN SELECT source_requirement_id FROM trace_edges WHERE project_id = ? AND target_requirement_id = ?",
                (project_id, fixture["requirements"][0]),
            ),
            "impact_edge_scan": connection.execute(
                "EXPLAIN QUERY PLAN SELECT DISTINCT target_requirement_id, source_requirement_id FROM trace_edges WHERE project_id = ?",
                (project_id,),
            ),
            "nodes_by_project": connection.execute(
                "EXPLAIN QUERY PLAN SELECT * FROM trace_requirement_state WHERE project_id = ? ORDER BY sequence",
                (project_id,),
            ),
        }
        details = {name: [row["detail"] for row in query] for name, query in plans.items()}
    for name, limit in (("graph", 3), ("impact", 4), ("sdoc_render", 3)):
        assert counts[name]["total"] <= limit, (name, counts[name])
    for name, plan in details.items():
        assert any("SEARCH" in row and "project_id=?" in row for row in plan), (name, plan)
    counts["report_create"] = report_query_count(database, fixture)
    return {"counts": counts, "scoped_query_plans": details}


def run(source_backup):
    source_inspection = inspect_database(source_backup)
    assert_equal(source_inspection["schema_version"], 7)
    source_digest = digest_file(source_backup)
    fixtures = load_fixtures(source_backup)
    with TemporaryDirectory(prefix="workbench-m06-") as folder:
        temporary = Path(folder)
        source = temporary / "source"
        database = source / DATABASE_NAME
        initial_restore = cli("restore", "--source", source_backup, "--data-dir", source)
        assert_equal(initial_restore["source_sha256"], source_digest)
        assert_equal(load_fixtures(database), fixtures)
        load = {}
        artifacts = {}
        expected = {}
        with server(source) as port:
            for fixture, other in fixture_pairs(fixtures):
                name = fixture["name"]
                edges, distances = seed_graph(port, fixture, other)
                graph, impact = verify_graph(port, fixture, other, edges, distances)
                timings, artifacts[name] = measure_operations(port, fixture, other, len(edges))
                load[name] = {
                    "nodes": len(graph["nodes"]),
                    "edges": len(edges),
                    "dependency_edges": sum(edge["relation"] == "DEPENDS_ON" for edge in edges.values()),
                    "refinement_edges": sum(edge["relation"] == "REFINES" for edge in edges.values()),
                    "impacted_nodes": len(impact["impacted"]),
                    "max_impact_distance": max(distances.values()),
                    "http_timings": timings,
                }
                expected[name] = edges, distances, graph, impact
        destination, recovery = packs_and_restores(source, temporary / "recovery")
        recovery["projects"] = {}
        with server(destination) as port:
            for fixture, other in fixture_pairs(fixtures):
                name = fixture["name"]
                edges, distances, graph, impact = expected[name]
                assert_equal(verify_graph(port, fixture, other, edges, distances), (graph, impact))
                verify_historical_report(port, fixture, other)
                saved = artifacts[name]
                verify_report(port, fixture, other, saved["report"], saved["report_hashes"])
                sdoc = verify_trace_export(port, fixture, other, saved["trace_export"])
                recovery["projects"][name] = {
                    "graph_and_impact_equal_after_restore": True,
                    "legacy_report_sha256": fixture["historical_report_hashes"],
                    "new_report_sha256": saved["report_hashes"],
                    "sdoc_sha256": sha256(sdoc).hexdigest(),
                }
        for fixture in fixtures:
            load[fixture["name"]]["domain_sql"] = query_evidence(destination / DATABASE_NAME, fixture)
        assert_equal(digest_file(source_backup), source_digest)
        return {
            "status": "PASS",
            "conditions": {
                "platform": platform.platform(),
                "cpu": platform.processor(),
                "logical_cpus": os.cpu_count(),
                "python": platform.python_version(),
                "sqlite": sqlite3.sqlite_version,
                "project_count": len(fixtures),
                "requirements_per_project": REQUIREMENTS_PER_PROJECT,
                "http_transport": "Loopback production API through response read and JSON decode",
                "sql_counter": "SQLite trace callback in separate direct domain calls on the restored database",
                "fixture": "Gate 1 synthetic backup restored through the M06 schema, then seeded over HTTP",
            },
            "legacy_backup": {**source_inspection, "sha256": source_digest},
            "initial_restore": initial_restore,
            "load": load,
            "recovery": recovery,
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run M06 graph performance and recovery on the verified Gate 1 load backup")
    parser.add_argument("--source-backup", type=Path, required=True)
    parser.add_argument("--evidence", type=Path)
    options = parser.parse_args()
    result = run(options.source_backup.resolve())
    write_evidence(result, options.evidence)
    print(json.dumps(result, indent=2))
