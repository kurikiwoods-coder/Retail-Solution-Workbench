import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from core import database, fit_gap, projects, requirements


class FitGapReviewLineageTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "audit.sqlite3"
        scripts = sorted(database.MIGRATIONS.glob("000[1-7]_*.sql"))
        with patch.object(database, "_migrations", return_value=scripts):
            self.assertEqual(database.migrate(self.path), 7)
        with database.transaction(self.path, write=True) as connection:
            self.project = projects.create_project(connection, "Synthetic lineage fixture")["id"]
            self.requirement = requirements.create_requirement(connection, self.project, {
                "statement": "Review synthetic records", "category": "INVENTORY",
                "stakeholder_id": None, "priority": "MEDIUM", "acceptance_criterion": "Keep original decision history",
                "in_scope": True, "evidence_ids": [],
            })["id"]

    def add_legacy_review(self, connection, row_order, identifier, predecessor, timestamp="2026-12-04T12:00:00Z"):
        connection.execute(
            """
            INSERT INTO fit_gap_reviews (
                rowid, project_id, id, requirement_id, requirement_revision, previous_review_id, status, category,
                reviewer, rationale, assumptions, constraints, critical_blocker, created_at
            ) VALUES (?, ?, ?, ?, 1, ?, 'REJECTED', 'UNKNOWN', 'Synthetic reviewer', 'Needs evidence', '', '', 0, ?)
            """,
            (row_order, self.project, identifier, self.requirement, predecessor, timestamp),
        )

    def test_backfill_preserves_history_shape_order_and_current_decision(self):
        with database.transaction(self.path, write=True) as connection:
            self.add_legacy_review(connection, 10, "z-first", None)
            self.add_legacy_review(connection, 20, "m-second", "z-first")
            self.add_legacy_review(connection, 30, "a-third", "m-second", "2026-12-04T11:00:00Z")
            old_history = [dict(row) for row in connection.execute("SELECT * FROM fit_gap_reviews ORDER BY rowid DESC")]
            for row in old_history:
                row.update(critical_blocker=False, candidate_ids=[], invalidated_at=None, invalidated_reason=None)
        scripts = sorted(database.MIGRATIONS.glob("000[1-9]_*.sql"))
        with patch.object(database, "_migrations", return_value=scripts):
            self.assertEqual(database.migrate(self.path), 9)
            self.assertEqual(database.migrate(self.path), 9)
            self.assertEqual(database.inspect_database(self.path), {
                "schema_version": 9, "integrity": "ok", "foreign_keys": "ok",
            })
        with database.transaction(self.path) as connection:
            self.assertEqual(fit_gap.list_reviews(connection, self.project, self.requirement, 20, 0), old_history)
            self.assertEqual(fit_gap.list_reviews(connection, self.project, self.requirement, 1, 1), [old_history[1]])
            row = fit_gap.matrix(connection, self.project)["rows"][0]
            self.assertEqual((row["review"], row["review_state"]), (old_history[0], "REJECTED"))
            self.assertEqual([tuple(row) for row in connection.execute(
                "SELECT id, review_sequence FROM fit_gap_reviews ORDER BY review_sequence"
            )], [("z-first", 1), ("m-second", 2), ("a-third", 3)])

    def test_migration_rolls_back_when_topology_disagrees_with_legacy_order(self):
        with database.transaction(self.path, write=True) as connection:
            self.add_legacy_review(connection, 20, "root", None)
            self.add_legacy_review(connection, 10, "precedes-root-in-storage", "root")
            before = [tuple(row) for row in connection.execute("SELECT * FROM fit_gap_reviews ORDER BY rowid")]
        with self.assertRaisesRegex(sqlite3.IntegrityError, "fit_gap_review_history_matches_legacy_order"):
            database.migrate(self.path)
        with database.transaction(self.path) as connection:
            self.assertEqual(connection.execute("PRAGMA user_version").fetchone()[0], 8)
            self.assertEqual(
                [tuple(row) for row in connection.execute("SELECT * FROM fit_gap_reviews ORDER BY rowid")], before,
            )
            self.assertNotIn("review_sequence", [
                row["name"] for row in connection.execute("PRAGMA table_info(fit_gap_reviews)")
            ])

    def test_migration_rejects_existing_branch(self):
        with database.transaction(self.path, write=True) as connection:
            self.add_legacy_review(connection, 1, "root", None)
            self.add_legacy_review(connection, 2, "branch-one", "root")
            self.add_legacy_review(connection, 3, "branch-two", "root")
        with self.assertRaises(sqlite3.IntegrityError):
            database.migrate(self.path)
        self.assertEqual(database.inspect_database(self.path)["schema_version"], 8)

    def test_migration_rejects_existing_additional_root_or_detached_cycle(self):
        with database.transaction(self.path, write=True) as connection:
            self.add_legacy_review(connection, 1, "root", None)
        for predecessor in (None, "detached"):
            with self.subTest(predecessor=predecessor):
                with database.transaction(self.path, write=True) as connection:
                    self.add_legacy_review(connection, 2, "detached", predecessor)
                with self.assertRaisesRegex(sqlite3.IntegrityError, "fit_gap_review_history_matches_legacy_order"):
                    database.migrate(self.path)
                with database.transaction(self.path, write=True) as connection:
                    self.assertEqual(connection.execute("PRAGMA user_version").fetchone()[0], 8)
                    connection.execute("DELETE FROM fit_gap_reviews WHERE id = 'detached'")

    def test_appends_advance_sequence_and_database_rejects_inconsistent_writes(self):
        database.migrate(self.path)
        review_fields = {
            "revision": 1, "previous_review_id": None, "candidate_ids": [],
            "status": "REJECTED", "category": "UNKNOWN", "reviewer": "Synthetic reviewer",
            "rationale": "Needs evidence", "assumptions": "", "constraints": "", "critical_blocker": False,
        }
        with database.transaction(self.path, write=True) as connection:
            first = fit_gap.create_review(connection, self.project, self.requirement, review_fields)
            second = fit_gap.create_review(connection, self.project, self.requirement, {
                **review_fields, "previous_review_id": first["id"],
            })
            with self.assertRaisesRegex(projects.RecordConflict, "review changed"):
                fit_gap.create_review(connection, self.project, self.requirement, {
                    **review_fields, "previous_review_id": first["id"],
                })
            invalid_inserts = [
                ("INSERT", "new-root", None, 3),
                ("INSERT", "stale-predecessor", first["id"], 3),
                ("INSERT", "skipped-sequence", second["id"], 4),
                ("INSERT", "no-sequence", second["id"], None),
                ("INSERT OR REPLACE", first["id"], second["id"], 3),
            ]
            for statement, identifier, predecessor, sequence in invalid_inserts:
                with self.subTest(identifier=identifier):
                    with self.assertRaisesRegex(sqlite3.IntegrityError, "must append"):
                        connection.execute(
                            f"""
                            {statement} INTO fit_gap_reviews (
                                project_id, id, requirement_id, requirement_revision, previous_review_id, status,
                                category, reviewer, rationale, assumptions, constraints, critical_blocker,
                                created_at, review_sequence
                            ) VALUES (?, ?, ?, 1, ?, 'REJECTED', 'UNKNOWN', 'Synthetic reviewer',
                                      'Needs evidence', '', '', 0, '2026-12-04T12:00:00Z', ?)
                            """,
                            (self.project, identifier, self.requirement, predecessor, sequence),
                        )
            with self.assertRaisesRegex(sqlite3.IntegrityError, "immutable"):
                connection.execute("UPDATE fit_gap_reviews SET reviewer = 'Rewritten' WHERE id = ?", (first["id"],))
            with self.assertRaisesRegex(sqlite3.IntegrityError, "immutable"):
                connection.execute("DELETE FROM fit_gap_reviews WHERE id = ?", (second["id"],))
            self.assertEqual(fit_gap.list_reviews(connection, self.project, self.requirement, 20, 0), [second, first])
            self.assertNotIn("review_sequence", second)
