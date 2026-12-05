import sqlite3
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from core import projects
from core.backup import backup, restore
from core.database import APPLICATION_ID, MIGRATIONS, connect, inspect_database, migrate, transaction


class ProjectManagementTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.database = self.root / "workbench.sqlite3"

    def test_m01_projects_are_compatible_with_customer_and_scope_fields(self):
        with closing(sqlite3.connect(self.database)) as connection, connection:
            for version in ("0001_projects.sql", "0002_project_revision.sql"):
                connection.executescript((MIGRATIONS / version).read_text(encoding="utf-8"))
            connection.execute(f"PRAGMA application_id = {APPLICATION_ID}")
            connection.execute("PRAGMA user_version = 2")
            connection.execute(
                "INSERT INTO projects (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
                ("legacy", "Synthetic M01 project", "2026-12-04T00:00:00Z", "2026-12-04T00:00:00Z"),
            )
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            project = projects.require_project(connection, "legacy")
            self.assertEqual(project["status"], "ACTIVE")
            self.assertIsNone(project["customer_id"])
            self.assertEqual(project["scope"], "")
            self.assertEqual(project["exclusions"], "")
            self.assertEqual(project["revision"], 1)
            customer = projects.create_customer(connection, "Synthetic customer")
            updated = projects.edit_project(connection, project["id"], project["revision"], {
                "customer_id": customer["id"], "store_count": 50,
                "scope": "Store replenishment", "exclusions": "Payroll",
            })
            self.assertEqual(updated["id"], project["id"])
            self.assertEqual(updated["customer_id"], customer["id"])
            self.assertEqual(updated["scope"], "Store replenishment")
            self.assertEqual(updated["exclusions"], "Payroll")
            self.assertEqual(updated["revision"], 2)
            with self.assertRaises(projects.RecordConflict) as conflict:
                projects.edit_project(connection, project["id"], 1, {"scope": "Old update"})
            self.assertEqual(conflict.exception.code, "stale_revision")
            self.assertEqual(projects.require_project(connection, "legacy")["scope"], "Store replenishment")

    def test_scoped_stakeholders_and_foreign_keys(self):
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            first = projects.create_project(connection, "Synthetic A")
            second = projects.create_project(connection, "Synthetic B")
            stakeholder = projects.create_stakeholder(connection, first["id"], "Synthetic lead", role="Operations")
            self.assertEqual(projects.list_stakeholders(connection, second["id"], 100, 0), [])
            with self.assertRaises(projects.RecordNotFound):
                projects.require_stakeholder(connection, second["id"], stakeholder["id"])
            with self.assertRaises(projects.RecordNotFound):
                projects.edit_stakeholder(connection, second["id"], stakeholder["id"], 1, {"role": "Wrong"})
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute(
                    "INSERT INTO stakeholders (project_id, id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                    ("missing", "orphan", "Orphan", first["created_at"], first["updated_at"]),
                )
            revised = projects.edit_stakeholder(
                connection, first["id"], stakeholder["id"], 1, {"notes": "Confirm inventory rules"}
            )
            self.assertEqual(revised["role"], "Operations")
            self.assertEqual(revised["revision"], 2)
            with self.assertRaises(projects.RecordConflict):
                projects.archive_stakeholder(connection, first["id"], stakeholder["id"], 1)

    def test_archive_and_backup_recovery_preserve_scope_and_links(self):
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            customer = projects.create_customer(connection, "Synthetic each-store operator")
            first = projects.create_project(connection, "Synthetic A", customer_id=customer["id"])
            second = projects.create_project(connection, "Synthetic B")
            stakeholder = projects.create_stakeholder(connection, first["id"], "Synthetic lead")
            archived_customer = projects.archive_customer(connection, customer["id"], 1)
            self.assertEqual(archived_customer["status"], "ARCHIVED")
            self.assertEqual(projects.list_customers(connection, 10, 0), [])
            self.assertEqual(len(projects.list_customers(connection, 10, 0, True)), 1)
            self.assertEqual(projects.require_project(connection, first["id"])["customer_id"], customer["id"])
            with self.assertRaises(projects.RecordConflict):
                projects.create_project(connection, "New assignment", customer_id=customer["id"])
            first = projects.edit_project(connection, first["id"], 1, {"assumptions": "One distribution center"})
            stakeholder = projects.archive_stakeholder(connection, first["id"], stakeholder["id"], 1)
            archived_project = projects.archive_project(connection, first["id"], first["revision"])
            self.assertEqual(archived_project["status"], "ARCHIVED")
            self.assertEqual([record["id"] for record in projects.list_projects(connection, 10, 0)], [second["id"]])
            with self.assertRaises(projects.RecordConflict):
                projects.create_stakeholder(connection, first["id"], "New stakeholder")
            self.assertEqual(projects.list_stakeholders(connection, first["id"], 10, 0), [])
            self.assertEqual(projects.list_stakeholders(connection, first["id"], 10, 0, True)[0]["id"], stakeholder["id"])

        snapshot = self.root / "archive.sqlite3"
        backup(self.database, snapshot)
        recovered = self.root / "restored" / self.database.name
        restore(snapshot, recovered)
        self.assertEqual(inspect_database(recovered)["foreign_keys"], "ok")
        with closing(connect(recovered, "ro")) as connection:
            self.assertEqual(dict(projects.require_project(connection, first["id"])), dict(archived_project))
            self.assertEqual(dict(projects.require_stakeholder(connection, first["id"], stakeholder["id"])),
                             dict(stakeholder))
            with self.assertRaises(projects.RecordConflict):
                projects.require_project(connection, first["id"], active=True)


if __name__ == "__main__":
    unittest.main()
