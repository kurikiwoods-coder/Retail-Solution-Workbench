from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest
from xml.etree import ElementTree as ET

from core import database, discovery, processes, projects, requirements
from core.backup import backup, restore
from gate1_load_recovery import request, server


class ProcessTests(unittest.TestCase):
    def setUp(self):
        work = TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.path = Path(work.name) / "workbench.sqlite3"
        database.migrate(self.path)
        self.source_fields = {"title": "Fixture B handover", "origin": "Synthetic", "type": "NOTE",
                              "authorization": "LOCAL_ONLY", "content": "Store receives new inventory at a staging area."}
        self.requirement_fields = {
            "statement": "Track staging area", "category": "INVENTORY", "priority": "HIGH",
            "acceptance_criterion": "Audit staging", "in_scope": True, "evidence_ids": [], "stakeholder_id": None,
        }
        with database.transaction(self.path, write=True) as connection:
            self.project = projects.create_project(connection, "Synthetic process project")["id"]
            self.foreign = projects.create_project(connection, "Synthetic second project")["id"]
            self.source = discovery.create_source(connection, self.project, self.source_fields)
            source_revision = self.source["current_revision"]["id"]
            self.evidence = discovery.create_evidence(connection, self.project, source_revision, "line 1", "new inventory")["id"]
            self.requirement = requirements.create_requirement(connection, self.project, self.requirement_fields)["id"]
            self.foreign_requirement = requirements.create_requirement(connection, self.foreign, self.requirement_fields)["id"]

    def process(self, *, evidence=True, requirement=True):
        return {"title": "到货登记 & 审核", "nodes": [
            {"id": "receive", "label": "收货 <inventory>", "evidence_ids": [self.evidence] if evidence else []},
            {"id": "check", "label": "Check staging", "requirements": [
                {"requirement_id": self.requirement, "revision": 1},
            ] if requirement else []},
        ], "edges": [
            {"source": "receive", "target": "check", "label": 'Route checks "A&B"'},
            {"source": "check", "target": "receive", "label": "Rework"},
        ]}

    def test_versioned_kinds_and_reproducible_svg(self):
        with database.transaction(self.path, write=True) as connection:
            source = self.process()
            first = processes.create_revision(connection, self.project, "AS_IS", 0, source)
            self.assertEqual(processes.create_revision(connection, self.project, "TO_BE", 0, source)["revision"], 1)
            self.assertEqual(processes.create_revision(connection, self.project, "AS_IS", 1, source)["revision"], 2)
            older = processes.require_revision(connection, self.project, "AS_IS", 1)
            self.assertEqual(older, {**first, "status": "SUPERSEDED"})
            self.assertEqual(processes.assert_fresh(connection, self.project, "TO_BE", 1)["status"], "CURRENT")
            with self.assertRaises(projects.RecordConflict) as superseded:
                processes.assert_fresh(connection, self.project, "AS_IS", 1)
            self.assertEqual(superseded.exception.code, "stale_process_revision")
            self.assertEqual([row["revision"] for row in processes.list_revisions(connection, self.project, "AS_IS", 10, 0)], [2, 1])
            diagram = processes.get_diagram(connection, self.project, "AS_IS", 1)
            self.assertEqual(diagram, processes.render_diagram(older))
            self.assertEqual(sha256(diagram).hexdigest(), first["diagram_sha256"])
            svg = ET.fromstring(diagram)
            namespace = "{http://www.w3.org/2000/svg}"
            self.assertEqual(len([item for item in svg.iter(namespace + "path") if "marker-end" in item.attrib]), 2)
            self.assertIn("收货 <inventory>", " ".join(item.text for item in svg.iter(namespace + "text")))
            self.assertIn(b"&lt;inventory&gt;", diagram)
            canonical = {key: first[key] for key in ("kind", "revision", "title", "nodes", "edges", "evidence_ids", "requirements")}
            expected = json.dumps(canonical, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()
            self.assertEqual(sha256(expected).hexdigest(), first["sha256"])

    def test_project_isolation_and_graph_validation(self):
        with database.transaction(self.path, write=True) as connection:
            foreign = self.process()
            foreign["nodes"][1]["requirements"][0]["requirement_id"] = self.foreign_requirement
            with self.assertRaises(projects.RecordNotFound):
                processes.create_revision(connection, self.project, "AS_IS", 0, foreign)
            with self.assertRaises(projects.RecordNotFound):
                processes.create_revision(connection, self.foreign, "AS_IS", 0, self.process(requirement=False))
            for edges in ([{"source": "receive", "target": "receive"}], [{"source": "receive", "target": "foreign"}],
                          self.process()["edges"] * 2):
                with self.subTest(edges=edges), self.assertRaises(projects.RecordConflict) as invalid:
                    processes.create_revision(connection, self.project, "AS_IS", 0, {**self.process(), "edges": edges})
                self.assertEqual(invalid.exception.code, "invalid_process_graph")
            self.assertEqual(processes.list_revisions(connection, self.project, "AS_IS", 10, 0), [])
            processes.create_revision(connection, self.project, "AS_IS", 0, self.process())
            with self.assertRaises(projects.RecordConflict) as stale:
                processes.create_revision(connection, self.project, "AS_IS", 0, self.process())
            self.assertEqual(stale.exception.code, "stale_revision")
            with self.assertRaises(projects.RecordNotFound):
                processes.get_diagram(connection, self.foreign, "AS_IS", 1)

    def test_source_and_requirement_changes_preserve_snapshot_and_backup(self):
        with database.transaction(self.path, write=True) as connection:
            as_is = processes.create_revision(connection, self.project, "AS_IS", 0, self.process(requirement=False))
            to_be = processes.create_revision(connection, self.project, "TO_BE", 0, self.process(evidence=False))
            saved = {kind: processes.get_diagram(connection, self.project, kind, 1) for kind in processes.KINDS}
            discovery.revise_source(connection, self.project, self.source["id"], 1, {
                **self.source_fields, "content": "The staging area has moved.",
            })
            self.assertEqual(processes.require_revision(connection, self.project, "AS_IS", 1), {**as_is, "status": "STALE"})
            self.assertEqual(processes.require_revision(connection, self.project, "TO_BE", 1), to_be)
            with self.assertRaises(projects.RecordConflict):
                processes.create_revision(connection, self.project, "AS_IS", 1, self.process())
            requirements.revise_requirement(connection, self.project, self.requirement, 1, {
                **self.requirement_fields, "stakeholder_id": None, "statement": "Track new staging area",
            })
            self.assertEqual(processes.require_revision(connection, self.project, "TO_BE", 1), {**to_be, "status": "STALE"})
            with self.assertRaises(projects.RecordConflict):
                processes.assert_fresh(connection, self.project, "TO_BE", 1)

        checkpoint = self.path.with_name("checkpoint.sqlite3")
        destination = self.path.parent / "restore" / self.path.name
        backup(self.path, checkpoint)
        self.assertEqual(restore(checkpoint, destination)["foreign_keys"], "ok")
        with database.transaction(destination) as connection:
            for kind in processes.KINDS:
                self.assertEqual(processes.require_revision(connection, self.project, kind, 1)["status"], "STALE")
                self.assertEqual(processes.get_diagram(connection, self.project, kind, 1), saved[kind])

    def test_failed_revision_rolls_back_refs_and_published_rows_are_immutable(self):
        with database.transaction(self.path, write=True) as connection:
            connection.execute("""
                CREATE TEMP TRIGGER fail_process_insert BEFORE INSERT ON process_revisions
                BEGIN SELECT RAISE(ABORT, 'synthetic insert failure'); END
            """)
            with self.assertRaisesRegex(sqlite3.IntegrityError, "synthetic insert failure"):
                processes.create_revision(connection, self.project, "AS_IS", 0, self.process())
            for table in ("process_revisions", "process_revision_evidence", "process_revision_requirements"):
                self.assertEqual(connection.execute(f"SELECT count(*) FROM {table}").fetchone()[0], 0)
            connection.execute("DROP TRIGGER fail_process_insert")
            processes.create_revision(connection, self.project, "AS_IS", 0, self.process())
            for statement in (
                "UPDATE process_revisions SET diagram = x'00'",
                "DELETE FROM process_revision_evidence",
                "UPDATE process_revision_requirements SET requirement_revision = 2",
            ):
                with self.assertRaisesRegex(sqlite3.IntegrityError, "immutable"):
                    connection.execute(statement)
            with self.assertRaisesRegex(sqlite3.IntegrityError, "immutable"):
                connection.execute("INSERT OR REPLACE INTO process_revision_evidence VALUES (?, 'AS_IS', 1, ?)",
                                   (self.project, self.evidence))
        self.assertEqual(database.inspect_database(self.path)["foreign_keys"], "ok")

    def test_concurrent_writers_cannot_publish_two_first_revisions(self):
        barrier = Barrier(2)

        def write():
            barrier.wait(timeout=10)
            with database.transaction(self.path, write=True) as connection:
                try:
                    return processes.create_revision(connection, self.project, "AS_IS", 0, self.process())["revision"]
                except projects.RecordConflict as error:
                    return error.code

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(lambda _: write(), range(2)), [1, "stale_revision"])

    def test_loopback_http_versions_and_svg(self):
        path = f"/projects/{self.project}/processes/AS_IS/revisions"
        with server(self.path.parent) as port:
            self.assertEqual(request(port, "GET", path), [])
            saved = request(port, "POST", path, data={"revision": 0, **self.process()}, expected=201)
            self.assertEqual(request(port, "GET", f"{path}/1"), saved)
            svg = request(port, "GET", f"{path}/1/diagram.svg")
            self.assertEqual(sha256(svg).hexdigest(), saved["diagram_sha256"])
            request(port, "GET", f"/projects/{self.foreign}/processes/AS_IS/revisions/1/diagram.svg", expected=404)
            request(port, "POST", path, data={"revision": 0, **self.process()}, expected=409)
