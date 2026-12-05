import argparse
import hashlib
import http.client
import json
import os
import platform
import socket
import sqlite3
import subprocess
import sys
from contextlib import closing, contextmanager
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from time import perf_counter, sleep


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from apps.api.config import DATABASE_NAME
from core import discovery, fit_gap, maturity, projects, requirements, scenarios
from core.database import migrate, transaction

REQUIREMENTS_PER_PROJECT = 200
SAMPLES = 5
FORMATS = ("csv", "md", "html")


def assert_equal(actual, expected):
    if actual != expected:
        raise AssertionError(f"Expected {expected!r}, received {actual!r}")


def seed(database):
    migrate(database)
    fixtures = []
    with transaction(database, write=True) as connection:
        for code in ("SYNTHETIC A", "SYNTHETIC B"):
            project = projects.create_project(connection, code)
            project_id = project["id"]
            source = discovery.create_source(connection, project_id, {
                "title": f"{code} report", "type": "REPORT", "origin": "Synthetic load fixture",
                "authorization": "LOCAL_ONLY", "content": f"{code} supports stock counts and POS alerts.",
            })["current_revision"]
            excerpt = discovery.create_evidence(connection, project_id, source["id"], "Paragraph 1", f"{code} supports")
            capability = requirements.create_capability(connection, project_id, {
                "product": "Synthetic Retail", "module": "Inventory", "product_version": "1.0",
                "statement": "Stock counts and POS alerts", "constraints": "Offline fixture",
                "source_revision_id": source["id"], "validity": "ACTIVE", "verification_state": "VERIFIED",
            })
            records = []
            for index in range(REQUIREMENTS_PER_PROJECT):
                record = requirements.create_requirement(connection, project_id, {
                    "statement": f"{code} stock and POS requirement {index + 1:03d}", "category": "INVENTORY",
                    "stakeholder_id": None, "priority": "HIGH", "acceptance_criterion": "Seen in synthetic report",
                    "in_scope": True, "evidence_ids": [excerpt["id"]],
                })
                records.append(record["id"])
                candidate = fit_gap.create_candidate(connection, project_id, record["id"], {
                    "revision": 1, "capability_id": capability["id"], "capability_revision": 1,
                })
                fit_gap.create_review(connection, project_id, record["id"], {
                    "revision": 1, "previous_review_id": None, "candidate_ids": [candidate["id"]],
                    "status": "APPROVED", "category": "STANDARD" if index % 2 == 0 else "CONFIGURATION",
                    "reviewer": "Synthetic reviewer", "rationale": "Fixture evidence reviewed",
                    "assumptions": "", "constraints": "", "critical_blocker": False,
                })
            assessment = maturity.create_assessment(connection, project_id, {
                "name": "Synthetic assessment", "rubric_version": 1, "priorities": {},
                "answers": {"INVENTORY-1": {"value": 3, "evidence_ids": [excerpt["id"]]}},
            })
            variant = {"initial_cost": "100", "recurring_costs": [], "recurring_benefits": [{
                "id": "benefit", "label": "Synthetic benefit", "currency": "USD", "amounts": ["60"],
            }]}
            scenario = scenarios.create_scenario(connection, project_id, {
                "name": "Synthetic value", "currency": "USD", "horizon_years": 3,
                "variants": {label: variant for label in ("LOW", "BASE", "HIGH")},
            })
            fixtures.append({
                "project_id": project_id, "name": code, "requirements": records, "evidence_id": excerpt["id"],
                "input": {
                    "assessment_id": assessment["id"], "assessment_revision": 1,
                    "scenario_id": scenario["id"], "scenario_revision": 1, "risks": ["Synthetic load scenario"],
                },
            })
    return fixtures


def request(port, method, path, *, data=None, expected=200, accept_language=None):
    headers = {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{port}"} if data is not None else {}
    if accept_language is not None:
        headers["Accept-Language"] = accept_language
    with closing(http.client.HTTPConnection("127.0.0.1", port, timeout=30)) as client:
        client.request(method, f"/api/v1{path}", None if data is None else json.dumps(data), headers)
        response = client.getresponse()
        content = response.read()
        assert_equal(response.status, expected)
        return json.loads(content) if response.getheader("Content-Type", "").startswith("application/json") else content


def command(*arguments):
    return [sys.executable, "-B", "-m", "apps.api", *map(str, arguments)]


@contextmanager
def server(data_dir):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    with TemporaryDirectory() as scratch:
        with (Path(scratch) / "server.log").open("w+b") as logs:
            with subprocess.Popen(command("serve", "--port", port, "--data-dir", data_dir), cwd=ROOT,
                                  stdin=subprocess.DEVNULL, stdout=logs, stderr=subprocess.STDOUT) as process:
                try:
                    for _ in range(120):
                        if process.poll() is not None:
                            break
                        try:
                            request(port, "GET", "/health")
                        except OSError:
                            sleep(0.1)
                            continue
                        break
                    else:
                        raise RuntimeError("Timed out starting local application")
                    if process.poll() is not None:
                        logs.seek(0)
                        raise RuntimeError(logs.read().decode("utf-8", "replace"))
                    yield port
                finally:
                    if process.poll() is None:
                        process.terminate()
                        process.wait(timeout=10)


def measure(action, samples, threshold):
    durations = []
    for _ in range(samples):
        started = perf_counter()
        action()
        durations.append((perf_counter() - started) * 1000)
    result = {"samples": samples, "median_ms": round(median(durations), 2), "max_ms": round(max(durations), 2)}
    if max(durations) >= threshold:
        raise AssertionError(f"Expected latency below {threshold} ms, measured {result}")
    return result


def list_and_filter(port, fixture, other):
    path = f"/projects/{fixture['project_id']}"
    listed = request(port, "GET", f"{path}/requirements?limit={REQUIREMENTS_PER_PROJECT}")
    assert_equal([row["id"] for row in listed], fixture["requirements"])
    matrix = request(port, "GET", f"{path}/fit-gap")
    assert_equal(matrix["summary"]["denominator"], REQUIREMENTS_PER_PROJECT)
    selected = [row for row in matrix["rows"] if row["effective_category"] == "CONFIGURATION"]
    assert_equal(len(selected), REQUIREMENTS_PER_PROJECT // 2)
    request(port, "GET", f"{path}/requirements/{other['requirements'][0]}", expected=404)
    request(port, "GET", f"{path}/evidence/{other['evidence_id']}", expected=404)


def files(port, fixture, metadata):
    path = f"/projects/{fixture['project_id']}/exports/{metadata['id']}"
    returned = {}
    for format_name in FORMATS:
        content = request(port, "GET", f"{path}/files/{format_name}")
        assert_equal(fixture["name"].encode() in content, True)
        returned[format_name] = hashlib.sha256(content).hexdigest()
    assert_equal(returned, {file["format"]: file["sha256"] for file in metadata["files"]})
    return returned


def digest_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def run(backup_dir):
    with TemporaryDirectory(prefix="workbench-gate1-") as folder:
        temporary = Path(folder)
        data_dir = temporary / "source"
        restored_dir = temporary / "restored"
        backup_path = (backup_dir or temporary / "backup") / "gate1-load.sqlite3"
        first, second = seed(data_dir / DATABASE_NAME)
        measurements = {}
        snapshots = {}
        with server(data_dir) as port:
            for fixture, other in ((first, second), (second, first)):
                project_path = f"/projects/{fixture['project_id']}"
                metrics = {
                    "list_matrix_filter_and_isolation": measure(lambda: list_and_filter(port, fixture, other), SAMPLES, 2000),
                }
                exports = []
                metrics["create_three_report_formats"] = measure(lambda: exports.append(request(
                    port, "POST", f"{project_path}/exports", data=fixture["input"], expected=201,
                )), 3, 15000)
                measurements[fixture["name"]] = metrics
                snapshots[fixture["name"]] = (exports[-1], files(port, fixture, exports[-1]))
        backup = json.loads(subprocess.check_output(
            command("backup", "--data-dir", data_dir, "--destination", backup_path), cwd=ROOT,
        ))
        restored = json.loads(subprocess.check_output(
            command("restore", "--source", backup_path, "--data-dir", restored_dir), cwd=ROOT,
        ))
        checked = json.loads(subprocess.check_output(command("check", "--data-dir", restored_dir), cwd=ROOT))
        digest = digest_file(backup_path)
        sidecar = backup_path.with_suffix(".sqlite3.sha256").read_text(encoding="ascii").strip()
        assert_equal(digest, sidecar)
        assert_equal(digest, backup["sha256"])
        assert_equal(digest, restored["source_sha256"])
        assert_equal(digest, digest_file(restored_dir / DATABASE_NAME))
        assert_equal(checked["integrity"], "ok")
        assert_equal(checked["foreign_keys"], "ok")
        with server(restored_dir) as port:
            for fixture, other in ((first, second), (second, first)):
                list_and_filter(port, fixture, other)
                metadata, original_hashes = snapshots[fixture["name"]]
                assert_equal(files(port, fixture, metadata), original_hashes)
                request(port, "GET", f"/projects/{other['project_id']}/exports/{metadata['id']}/files/csv", expected=404)
        return {
            "status": "PASS", "conditions": {
                "platform": platform.platform(), "cpu": platform.processor(), "logical_cpus": os.cpu_count(),
                "python": platform.python_version(), "sqlite": sqlite3.sqlite_version,
                "projects": 2, "requirements_per_project": REQUIREMENTS_PER_PROJECT,
                "transport": "loopback HTTP production API, request through decoded JSON and local category filter",
            },
            "timings": measurements, "recovery": {
                **checked, "backup_sha256": digest, "restored_sha256_before_restart": digest,
                "matching_report_sha256": {name: hashes for name, (_, hashes) in snapshots.items()},
                "project_isolation_verified_before_and_after_restore": True,
            },
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run Gate 1 local performance and recovery verification")
    parser.add_argument("--backup-dir", type=Path, help="Keep a verified synthetic backup in this directory")
    parser.add_argument("--evidence", type=Path, help="Write JSON evidence to this path")
    options = parser.parse_args()
    result = json.dumps(run(options.backup_dir), indent=2) + "\n"
    if options.evidence is not None:
        options.evidence.parent.mkdir(parents=True, exist_ok=True)
        options.evidence.write_text(result, encoding="utf-8")
    print(result, end="")
