import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from core import database, discovery, maturity, projects, requirements
from core.backup import backup, restore


HEADS = {
    "sources": ("source_revisions", "source_id"),
    "assessments": ("assessment_revisions", "assessment_id"),
    "requirements": ("requirement_revisions", "requirement_id"),
    "capabilities": ("capability_revisions", "capability_id"),
}
TIMESTAMP = "2026-12-04T12:00:00Z"


class RevisionHeadMigrationTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "legacy.sqlite3"
        scripts = sorted(database.MIGRATIONS.glob("000[1-7]_*.sql"))
        with patch.object(database, "_migrations", return_value=scripts):
            self.assertEqual(database.migrate(self.path), 7)
        with database.transaction(self.path, write=True) as connection:
            self.project = projects.create_project(connection, "Synthetic owned heads")["id"]
            self.other = projects.create_project(connection, "Synthetic foreign heads")["id"]
            self.seed(connection, self.project, "shared-id", 1, 1)
            self.seed(connection, self.project, "different-id", 2, 2)
            self.seed(connection, self.other, "shared-id", 1, 2)

    def seed(self, connection, project, identifier, sequence, revision):
        connection.execute(
            "INSERT OR IGNORE INTO rubric_versions VALUES (?, 1, '[]', '[]', ?)",
            (project, TIMESTAMP),
        )
        connection.execute(
            "INSERT INTO sources (project_id, id, revision, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (project, identifier, revision, TIMESTAMP, TIMESTAMP),
        )
        connection.execute(
            "INSERT INTO assessments VALUES (?, ?, ?, ?, ?)",
            (project, identifier, revision, TIMESTAMP, TIMESTAMP),
        )
        connection.execute(
            "INSERT INTO requirements VALUES (?, ?, ?, ?, ?, ?)",
            (project, identifier, sequence, revision, TIMESTAMP, TIMESTAMP),
        )
        connection.execute(
            "INSERT INTO capabilities VALUES (?, ?, ?, ?, ?)",
            (project, identifier, revision, TIMESTAMP, TIMESTAMP),
        )
        source_revision = f"{identifier}-{revision}"
        connection.execute(
            """
            INSERT INTO source_revisions
            VALUES (?, ?, ?, ?, 'Synthetic source', 'NOTE', '', 'LOCAL_ONLY', '', NULL, ?, ?)
            """,
            (project, source_revision, identifier, revision, "0" * 64, TIMESTAMP),
        )
        connection.execute(
            "INSERT INTO assessment_revisions VALUES (?, ?, ?, 'Synthetic assessment', 1, '{}', '{}', '{}', ?)",
            (project, identifier, revision, TIMESTAMP),
        )
        connection.execute(
            """
            INSERT INTO requirement_revisions
            VALUES (?, ?, ?, 'Synthetic requirement', 'INVENTORY', NULL, 'MEDIUM', '', 1, ?)
            """,
            (project, identifier, revision, TIMESTAMP),
        )
        connection.execute(
            """
            INSERT INTO capability_revisions
            VALUES (?, ?, ?, 'Synthetic product', 'Inventory', '1.0', 'Synthetic capability',
                    '', ?, 'ACTIVE', 'VERIFIED', ?)
            """,
            (project, identifier, revision, source_revision, TIMESTAMP),
        )

    def rows(self):
        with database.transaction(self.path) as connection:
            return {
                table: [tuple(row) for row in connection.execute(f"SELECT * FROM {table} ORDER BY project_id, id")]
                for table in HEADS
            }

    def point_head(self, connection, table, revision):
        connection.execute(
            f"UPDATE {table} SET revision = ? WHERE project_id = ? AND id = 'shared-id'",
            (revision, self.project),
        )

    def upgrade_heads(self):
        scripts = sorted(database.MIGRATIONS.glob("000[1-9]_*.sql"))
        with patch.object(database, "_migrations", return_value=scripts):
            self.assertEqual(database.migrate(self.path), 9)

    def test_upgrade_preserves_heads_and_enforces_owner_and_project_at_commit(self):
        before = self.rows()
        self.upgrade_heads()
        self.assertEqual(self.rows(), before)
        for table, (revisions, owner) in HEADS.items():
            with self.subTest(table=table):
                with self.assertRaises(sqlite3.IntegrityError):
                    with database.transaction(self.path, write=True) as connection:
                        self.point_head(connection, table, 2)
                        self.assertEqual(len(connection.execute("PRAGMA foreign_key_check").fetchall()), 1)
                with self.assertRaises(sqlite3.IntegrityError):
                    with database.transaction(self.path, write=True) as connection:
                        connection.execute(
                            f"DELETE FROM {revisions} WHERE project_id = ? AND {owner} = 'shared-id' AND revision = 1",
                            (self.project,),
                        )
        self.assertEqual(self.rows(), before)
        self.assertEqual(database.inspect_database(self.path)["foreign_keys"], "ok")

    def test_head_and_revision_can_be_created_in_one_transaction(self):
        self.upgrade_heads()
        with database.transaction(self.path, write=True) as connection:
            self.seed(connection, self.project, "new-id", 3, 1)
        self.assertEqual([len(rows) for rows in self.rows().values()], [4, 4, 4, 4])

    def test_caught_reference_errors_leave_no_incomplete_heads(self):
        self.upgrade_heads()
        before = self.rows()
        with database.transaction(self.path, write=True) as connection:
            foreign = projects.create_stakeholder(connection, self.other, "Foreign stakeholder")
            with self.assertRaises(projects.RecordNotFound):
                discovery.create_source(connection, self.project, {"stakeholder_id": foreign["id"]})
            with self.assertRaises(projects.RecordNotFound):
                maturity.create_assessment(connection, self.project, {"rubric_version": 999})
            with self.assertRaises(projects.RecordNotFound):
                requirements.create_requirement(connection, self.project, {"stakeholder_id": foreign["id"]})
            committed = projects.create_project(connection, "Unrelated valid write")
        self.assertEqual(self.rows(), before)
        with database.transaction(self.path) as connection:
            self.assertEqual(projects.require_project(connection, committed["id"])["name"], "Unrelated valid write")

    def test_invalid_legacy_head_rolls_back_rebuild_and_unpublished_restore(self):
        with database.transaction(self.path, write=True) as connection:
            self.point_head(connection, "capabilities", 2)
        before = self.rows()
        with self.assertRaisesRegex(database.DatabaseError, "foreign key check failed migrating to schema 8"):
            database.migrate(self.path)
        self.assertEqual(database.inspect_database(self.path)["schema_version"], 7)
        self.assertEqual(self.rows(), before)
        with database.transaction(self.path) as connection:
            for table in HEADS:
                self.assertEqual(len(connection.execute(f"PRAGMA foreign_key_list({table})").fetchall()), 1)
            self.assertEqual(connection.execute(
                "SELECT COUNT(*) FROM sqlite_schema WHERE name GLOB 'new_*'"
            ).fetchone()[0], 0)

        snapshot = self.path.with_name("legacy-checkpoint.sqlite3")
        backup(self.path, snapshot)
        destination = self.path.parent / "restored" / "workbench.sqlite3"
        with self.assertRaisesRegex(database.DatabaseError, "foreign key check failed migrating to schema 8"):
            restore(snapshot, destination)
        self.assertFalse(destination.parent.exists())


if __name__ == "__main__":
    unittest.main()
