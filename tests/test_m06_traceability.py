import sqlite3
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from core import database, discovery, projects, requirements, traceability
from core.backup import backup, restore


class TraceabilityTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "traceability.sqlite3"
        database.migrate(self.path)
        self.requirement_fields = {
            "category": "INVENTORY", "stakeholder_id": None, "priority": "HIGH",
            "acceptance_criterion": "Synthetic acceptance", "in_scope": True, "evidence_ids": [],
        }
        self.source_fields = {
            "title": "Store controls", "type": "NOTE", "origin": "Synthetic test",
            "authorization": "LOCAL_ONLY", "content": "Store stock controls apply to all locations.",
        }
        with database.transaction(self.path, write=True) as connection:
            self.project = projects.create_project(connection, "Traceability fixture")
            self.other = projects.create_project(connection, "Foreign fixture")
            self.source = discovery.create_source(connection, self.project["id"], self.source_fields)
            self.evidence = discovery.create_evidence(
                connection, self.project["id"], self.source["current_revision"]["id"],
                "Paragraph 1", "Store stock controls",
            )
            self.stock = self.requirement(connection, "Define stock controls", evidence_ids=[self.evidence["id"]])
            self.audit = self.requirement(connection, "Audit store inventory")
            self.report = self.requirement(connection, "Publish a store exception report", in_scope=False)
            self.foreign = self.requirement(connection, "Foreign requirement", self.other["id"])

    def requirement(self, connection, statement, project_id=None, **changes):
        return requirements.create_requirement(connection, project_id or self.project["id"], {
            **self.requirement_fields, "statement": statement, **changes,
        })

    def link(self, connection, source, target, relation="DEPENDS_ON"):
        return traceability.create_edge(connection, self.project["id"], {
            "source_requirement_id": source["id"], "source_revision": source["current_revision"]["revision"],
            "target_requirement_id": target["id"], "target_revision": target["current_revision"]["revision"],
            "relation": relation,
        })

    def test_direction_shortest_distances_pinned_history_and_isolation(self):
        project_id = self.project["id"]
        with database.transaction(self.path, write=True) as connection:
            self.assertEqual(self.stock["uid"], self.foreign["uid"])
            self.assertEqual(traceability.graph(connection, project_id)["edges"], [])
            audit_stock = self.link(connection, self.audit, self.stock)
            self.link(connection, self.report, self.audit, "REFINES")
            impact = traceability.impact(connection, project_id, self.stock["id"])
            self.assertEqual([(node["id"], node["distance"], node["scope"]) for node in impact["impacted"]], [
                (self.audit["id"], 1, "IN_SCOPE"), (self.report["id"], 2, "OUT_OF_SCOPE"),
            ])
            self.assertEqual(traceability.impact(connection, project_id, self.report["id"])["impacted"], [])
            with self.assertRaises(projects.RecordNotFound):
                self.link(connection, self.audit, self.foreign)
            with self.assertRaises(projects.RecordNotFound):
                traceability.impact(connection, project_id, self.foreign["id"])
            with self.assertRaises(projects.RecordConflict) as duplicate:
                self.link(connection, self.audit, self.stock)
            self.assertEqual(duplicate.exception.code, "duplicate_trace_link")
            new_stock = requirements.revise_requirement(connection, project_id, self.stock["id"], 1, {
                **self.stock["current_revision"], "statement": "Revise store controls",
            })
            self.assertEqual(new_stock["uid"], self.stock["uid"])
            with self.assertRaises(projects.RecordConflict) as stale:
                self.link(connection, self.audit, self.stock)
            self.assertEqual(stale.exception.code, "stale_trace_endpoint")
            new_link = self.link(connection, self.audit, new_stock)
            self.link(connection, self.report, new_stock)
            changed = traceability.graph(connection, project_id)
            self.assertEqual([node["id"] for node in changed["nodes"]], [
                self.stock["id"], self.audit["id"], self.report["id"],
            ])
            edges = {edge["id"]: edge for edge in changed["edges"]}
            self.assertEqual(edges[audit_stock["id"]], {**audit_stock, "status": "STALE"})
            self.assertEqual(edges[new_link["id"]], new_link)
            impact = traceability.impact(connection, project_id, self.stock["id"])
            self.assertEqual(impact["revision"], 2)
            self.assertEqual({node["id"]: node["distance"] for node in impact["impacted"]}, {
                self.audit["id"]: 1, self.report["id"]: 1,
            })
            self.assertEqual(traceability.graph(connection, self.other["id"])["edges"], [])

    def test_database_guards_long_cycles_and_immutable_history(self):
        project_id = self.project["id"]
        with database.transaction(self.path, write=True) as connection:
            edge = self.link(connection, self.report, self.audit, "REFINES")
            self.link(connection, self.audit, self.stock)
            for source, target in ((self.stock, self.report), (self.stock, self.stock)):
                with self.subTest(source=source["uid"], target=target["uid"]):
                    with self.assertRaises(projects.RecordConflict) as cycle:
                        self.link(connection, source, target, "REFINES")
                    self.assertEqual(cycle.exception.code, "trace_cycle")
            for statement, expected in (
                ("UPDATE trace_edges SET relation = 'REFINES' WHERE id = ?", "immutable"),
                ("DELETE FROM trace_edges WHERE id = ?", "immutable"),
            ):
                with self.assertRaisesRegex(sqlite3.IntegrityError, expected):
                    connection.execute(statement, (edge["id"],))
            with self.assertRaisesRegex(sqlite3.IntegrityError, "stale_trace_endpoint"):
                connection.execute(
                    "INSERT INTO trace_edges VALUES (?, 'foreign', ?, 1, ?, 1, 'DEPENDS_ON', ?)",
                    (project_id, self.audit["id"], self.foreign["id"], edge["created_at"]),
                )
            self.assertEqual(len(traceability.graph(connection, project_id)["edges"]), 2)

    def test_source_revision_history_impact_and_checkpoint_restore(self):
        project_id = self.project["id"]
        with database.transaction(self.path, write=True) as connection:
            audit_stock = self.link(connection, self.audit, self.stock)
            self.link(connection, self.report, self.audit)
            new_source = discovery.revise_source(connection, project_id, self.source["id"], 1, {
                **self.source_fields, "content": "Store stock controls require owner review.",
            })
            source_history = discovery.list_source_revisions(connection, project_id, self.source["id"], 10, 0)
            self.assertEqual([entry["revision"] for entry in source_history], [2, 1])
            self.assertEqual(source_history[0]["id"], new_source["current_revision"]["id"])
            self.assertEqual(source_history[1]["id"], self.source["current_revision"]["id"])
            graph = traceability.graph(connection, project_id)
            self.assertEqual(graph["nodes"][0]["provenance_status"], "STALE")
            self.assertEqual(next(edge for edge in graph["edges"] if edge["id"] == audit_stock["id"])["status"], "STALE")
            impact = traceability.impact(connection, project_id, self.stock["id"])
            self.assertEqual([node["id"] for node in impact["impacted"]], [self.audit["id"], self.report["id"]])
            with self.assertRaises(projects.RecordConflict) as stale:
                self.link(connection, self.stock, self.report)
            self.assertEqual(stale.exception.code, "stale_trace_endpoint")
        backup_path = self.path.with_name("checkpoint.sqlite3")
        restored = self.path.parent / "restored" / self.path.name
        backup(self.path, backup_path)
        self.assertEqual(restore(backup_path, restored)["foreign_keys"], "ok")
        with database.transaction(restored, write=True) as connection:
            self.assertEqual(traceability.graph(connection, project_id), graph)
            self.assertEqual(traceability.impact(connection, project_id, self.stock["id"]), impact)
            projects.archive_project(connection, project_id, 1)
            self.assertTrue(all(node["status"] == "ARCHIVED" for node in traceability.graph(connection, project_id)["nodes"]))
            with self.assertRaises(projects.RecordConflict) as archived:
                self.link(connection, self.audit, self.report)
            self.assertEqual(archived.exception.code, "archived_record")

    def test_concurrent_reverse_links_report_one_success_and_one_cycle(self):
        barrier = Barrier(2)

        def concurrent_link(source, target):
            barrier.wait(timeout=10)
            with database.transaction(self.path, write=True) as connection:
                try:
                    return self.link(connection, source, target)["status"]
                except projects.RecordConflict as conflict:
                    return conflict.code

        with ThreadPoolExecutor(max_workers=2) as pool:
            forward = pool.submit(concurrent_link, self.audit, self.stock)
            reverse = pool.submit(concurrent_link, self.stock, self.audit)
            self.assertCountEqual([forward.result(timeout=15), reverse.result(timeout=15)], ["ACTIVE", "trace_cycle"])
        with database.transaction(self.path) as connection:
            self.assertEqual(len(traceability.graph(connection, self.project["id"])["edges"]), 1)

    def test_stale_links_do_not_prevent_new_acyclic_links_or_loop_during_impact(self):
        project_id = self.project["id"]
        with database.transaction(self.path, write=True) as connection:
            former = self.link(connection, self.audit, self.stock)
            revised = requirements.revise_requirement(connection, project_id, self.stock["id"], 1, {
                **self.stock["current_revision"], "statement": "Revise and reverse the dependency",
            })
            reversed_edge = self.link(connection, revised, self.audit, "REFINES")
            self.assertEqual({edge["id"]: edge["status"] for edge in traceability.graph(connection, project_id)["edges"]}, {
                former["id"]: "STALE", reversed_edge["id"]: "ACTIVE",
            })
            for root, expected in ((self.stock, self.audit), (self.audit, self.stock)):
                rows = traceability.impact(connection, project_id, root["id"])["impacted"]
                self.assertEqual([(row["id"], row["distance"]) for row in rows], [(expected["id"], 1)])

    def test_evidence_and_source_archival_are_transactional(self):
        project_id = self.project["id"]
        with database.transaction(self.path, write=True) as connection:
            self.link(connection, self.audit, self.stock)
        with self.assertRaisesRegex(RuntimeError, "Force rollback"):
            with database.transaction(self.path, write=True) as connection:
                discovery.archive_evidence(connection, project_id, self.evidence["id"])
                self.assertEqual(traceability.graph(connection, project_id)["edges"][0]["status"], "STALE")
                raise RuntimeError("Force rollback")
        with database.transaction(self.path, write=True) as connection:
            self.assertEqual(traceability.graph(connection, project_id)["edges"][0]["status"], "ACTIVE")
            discovery.archive_source(connection, project_id, self.source["id"], 1)
            self.assertEqual(traceability.graph(connection, project_id)["edges"][0]["status"], "STALE")
        with database.transaction(self.path) as connection:
            self.assertEqual(traceability.graph(connection, project_id)["edges"][0]["status"], "STALE")
