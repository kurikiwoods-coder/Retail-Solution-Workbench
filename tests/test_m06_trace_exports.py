import argparse
from contextlib import closing
from hashlib import sha256
from http.client import HTTPConnection
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from gate1_load_recovery import request, server
from core import discovery, projects, requirements, traceability
from core.database import migrate, transaction


def fixture(database):
    migrate(database)
    with transaction(database, write=True) as connection:
        project = projects.create_project(connection, "Trace export verification")["id"]
        foreign = projects.create_project(connection, "Private unrelated fixture")["id"]
        source = discovery.create_source(connection, project, {
            "title": "Synthetic requirements", "origin": "Synthetic", "type": "REPORT",
            "content": "Confirm current stock.\nPlan replenishment.", "authorization": "LOCAL_ONLY",
        })
        snippet = discovery.create_evidence(
            connection, project, source["current_revision"]["id"], "附件 [1]", "Confirm current stock.",
        )
        fields = {
            "category": "INVENTORY", "stakeholder_id": None, "priority": "HIGH", "in_scope": True,
            "acceptance_criterion": "Confirm synthetic expected result", "evidence_ids": [snippet["id"]],
        }
        parent = requirements.create_requirement(connection, project, {**fields, "statement": "确认库存"})
        child_statement = "计划补货 [LINK: external]\n<<< \"值\""
        child = requirements.create_requirement(connection, project, {**fields, "statement": child_statement})
        leaf = requirements.create_requirement(connection, project, {**fields, "statement": "复核补货"})
        requirements.create_requirement(
            connection, foreign, {**fields, "statement": "foreign fixture phrase", "evidence_ids": []},
        )
        traceability.create_edge(connection, project, {
            "source_requirement_id": child["id"], "source_revision": 1,
            "target_requirement_id": parent["id"], "target_revision": 1, "relation": "REFINES",
        })
        traceability.create_edge(connection, project, {
            "source_requirement_id": leaf["id"], "source_revision": 1,
            "target_requirement_id": parent["id"], "target_revision": 1, "relation": "DEPENDS_ON",
        })
    return project, foreign, child, child_statement, fields


def download(port, url):
    with closing(HTTPConnection("127.0.0.1", port, timeout=10)) as connection:
        connection.request("GET", f"/api/v1{url}")
        response = connection.getresponse()
        return response.status, response.getheader("Content-Disposition"), response.read()


class TraceExportTests(unittest.TestCase):
    def test_versioned_scoped_export_bytes_pin_revisions_and_metadata(self):
        with TemporaryDirectory() as directory:
            folder = Path(directory)
            database = folder / "workbench.sqlite3"
            project, foreign, child, statement, fields = fixture(database)
            route = f"/projects/{project}/traceability/exports"
            with server(folder) as port:
                first = request(port, "POST", route, data={}, expected=201)
                url = f"{route}/{first['id']}/file"
                status, disposition, initial = download(port, url)
                self.assertEqual(status, 200)
                self.assertIn("attachment", disposition)
                self.assertEqual(sha256(initial).hexdigest(), first["sha256"])
                initial_text = initial.decode("utf-8")
                self.assertIn("VERSION: RSW-SDOC-1", initial_text)
                self.assertNotIn("foreign fixture phrase", initial_text)
                self.assertEqual(initial_text.count("\n  VALUE: REQ-0001-v1"), 2)
                self.assertEqual(download(port, f"/projects/{foreign}/traceability/exports/{first['id']}/file")[0], 404)
                metadata = [line.removeprefix("STATEMENT_JSON: ") for line in initial_text.splitlines()
                            if line.startswith("STATEMENT_JSON: ")]
                self.assertIn({"text": statement}, list(map(json.loads, metadata)))
                self.assertNotIn("[LINK:", initial_text)
                with transaction(database, write=True) as connection:
                    requirements.revise_requirement(connection, project, child["id"], 1, {
                        **fields, "statement": "新的补货流程",
                    })
                second = request(port, "POST", route, data={}, expected=201)
                self.assertEqual(request(port, "GET", route), [second, first])
                self.assertEqual(second["version"], 2)
                self.assertNotEqual(second["sha256"], first["sha256"])
                updated = download(port, f"{route}/{second['id']}/file")[2].decode("utf-8")
                self.assertIn("UID: REQ-0002-v1", updated)
                self.assertIn("UID: REQ-0002-v2", updated)
                self.assertIn('"status":"STALE"', updated)
                self.assertEqual(updated.count("\n  VALUE: REQ-0001-v1"), 1)
            with server(folder) as restarted_port:
                self.assertEqual(download(restarted_port, url)[2], initial)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sdoc", required=True, type=Path)
    arguments = parser.parse_args()
    with TemporaryDirectory() as directory:
        folder = Path(directory)
        project, _, _, _, _ = fixture(folder / "workbench.sqlite3")
        with server(folder) as port:
            route = f"/projects/{project}/traceability/exports"
            record = request(port, "POST", route, data={}, expected=201)
            artifact = request(port, "GET", f"{route}/{record['id']}/file")
            arguments.sdoc.write_bytes(artifact)
            print(json.dumps(record))
