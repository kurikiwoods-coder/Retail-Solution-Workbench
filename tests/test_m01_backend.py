import http.client
import json
import socket
import sqlite3
import subprocess
import sys
import time
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from core.backup import backup, restore
from core.database import APPLICATION_ID, MIGRATIONS, DatabaseError, connect, inspect_database, migrate, transaction
from core.projects import create_project, list_projects

ROOT = Path(__file__).resolve().parents[1]


class DatabaseFoundationTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.database = self.root / "instance" / "workbench.sqlite3"

    def test_fresh_database_restart_and_backup_restore(self):
        version = migrate(self.database)
        self.assertGreaterEqual(version, 2)
        with transaction(self.database, write=True) as connection:
            project = dict(create_project(connection, "Synthetic 50-store chain"))
        self.assertEqual(migrate(self.database), version)
        with transaction(self.database) as connection:
            self.assertEqual([dict(row) for row in list_projects(connection, 10, 0)], [project])

        snapshot = self.root / "backups" / "checkpoint.sqlite3"
        result = backup(self.database, snapshot)
        self.assertEqual(result["integrity"], "ok")
        self.assertEqual(result["foreign_keys"], "ok")
        with self.assertRaises(FileExistsError):
            backup(self.database, snapshot)

        recovered = self.root / "restored" / self.database.name
        restored = restore(snapshot, recovered)
        self.assertEqual(restored["source_sha256"], result["sha256"])
        self.assertEqual(inspect_database(recovered), inspect_database(self.database))
        with closing(connect(recovered, "ro")) as connection:
            self.assertEqual([dict(row) for row in list_projects(connection, 10, 0)], [project])
        with self.assertRaises(FileExistsError):
            restore(snapshot, recovered)
        expected = snapshot.read_bytes()
        snapshot.write_bytes(expected + b"edited")
        failed = self.root / "invalid-restore" / self.database.name
        with self.assertRaisesRegex(DatabaseError, "checksum does not match"):
            restore(snapshot, failed)
        self.assertFalse(failed.exists())

    def test_version_one_fixture_is_upgraded_without_rewriting_project_identity(self):
        self.database.parent.mkdir()
        with closing(sqlite3.connect(self.database)) as connection, connection:
            connection.executescript((MIGRATIONS / "0001_projects.sql").read_text(encoding="utf-8"))
            connection.execute(f"PRAGMA application_id = {APPLICATION_ID}")
            connection.execute("PRAGMA user_version = 1")
            connection.execute(
                "INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)",
                ("legacy-project", "Synthetic previous project", "2026-12-04T10:00:00Z"),
            )
        migrate(self.database)
        with closing(connect(self.database, "ro")) as connection:
            row = connection.execute("SELECT * FROM projects").fetchone()
            fields = ("id", "name", "created_at", "updated_at", "revision")
            self.assertEqual({field: row[field] for field in fields}, {
                "id": "legacy-project",
                "name": "Synthetic previous project",
                "created_at": "2026-12-04T10:00:00Z",
                "updated_at": "2026-12-04T10:00:00Z",
                "revision": 1,
            })

    def test_failed_migration_rolls_back_changes_and_schema_version(self):
        migrate(self.database)
        version = inspect_database(self.database)["schema_version"]
        scripts = self.root / "migrations"
        scripts.mkdir()
        for script in MIGRATIONS.glob("*.sql"):
            (scripts / script.name).write_bytes(script.read_bytes())
        (scripts / f"{version + 1:04d}_failure.sql").write_text(
            "CREATE TABLE migration_probe (id TEXT PRIMARY KEY);\n"
            "INSERT INTO missing_table VALUES ('failure');\n", encoding="utf-8",
        )
        with patch("core.database.MIGRATIONS", scripts), self.assertRaises(sqlite3.OperationalError):
            migrate(self.database)
        with closing(connect(self.database, "ro")) as connection:
            self.assertEqual(connection.execute("PRAGMA user_version").fetchone()[0], version)
            self.assertIsNone(connection.execute(
                "SELECT name FROM sqlite_schema WHERE name = 'migration_probe'"
            ).fetchone())

    def test_foreign_keys_and_project_scope_are_enforced_in_transactions(self):
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            self.assertEqual(connection.execute("PRAGMA foreign_keys").fetchone()[0], 1)
            first = create_project(connection, "Synthetic A")["id"]
            second = create_project(connection, "Synthetic B")["id"]
            connection.execute("""
                CREATE TEMP TABLE records (
                    project_id TEXT NOT NULL,
                    id TEXT NOT NULL,
                    PRIMARY KEY (project_id, id)
                )
            """)
            connection.execute("""
                CREATE TEMP TABLE links (
                    project_id TEXT NOT NULL,
                    record_id TEXT NOT NULL,
                    FOREIGN KEY (project_id, record_id) REFERENCES records (project_id, id)
                )
            """)
            connection.execute("INSERT INTO records VALUES (?, ?)", (first, "A1"))
            connection.execute("INSERT INTO records VALUES (?, ?)", (second, "B1"))
            connection.execute("INSERT INTO links VALUES (?, ?)", (first, "A1"))
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute("INSERT INTO links VALUES (?, ?)", (first, "B1"))
        try:
            with transaction(self.database, write=True) as connection:
                create_project(connection, "Rolled back")
                raise ValueError("Abort transaction")
        except ValueError:
            pass
        with transaction(self.database) as connection:
            self.assertEqual({row["name"] for row in list_projects(connection, 10, 0)}, {
                "Synthetic A", "Synthetic B",
            })

    def test_unrecognized_database_is_left_unchanged(self):
        self.database.parent.mkdir()
        with closing(sqlite3.connect(self.database)) as connection, connection:
            connection.execute("CREATE TABLE other_application (id INTEGER)")
        with self.assertRaisesRegex(DatabaseError, "already contains objects"):
            migrate(self.database)
        with closing(sqlite3.connect(self.database)) as connection:
            self.assertEqual(connection.execute("PRAGMA user_version").fetchone()[0], 0)
            self.assertEqual(connection.execute("PRAGMA application_id").fetchone()[0], 0)


class HttpFoundationTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        scratch = Path(folder.name)
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            self.port = listener.getsockname()[1]
        web = scratch / "assets"
        web.mkdir()
        (web / "index.html").write_text("<!doctype html><title>Synthetic M01</title>", encoding="utf-8")
        logs = (scratch / "local-process.log").open("w+b")
        self.addCleanup(logs.close)
        command = [
            sys.executable, "-m", "apps.api", "serve", "--port", str(self.port),
            "--data-dir", str(scratch / "saved"), "--web-dir", str(web),
        ]
        process = subprocess.Popen(command, cwd=ROOT, stdin=subprocess.DEVNULL,
                                   stdout=logs, stderr=subprocess.STDOUT)
        self.addCleanup(self.stop_server, process)
        for _attempt in range(120):
            if process.poll() is not None:
                break
            try:
                if self.request("GET", "/api/v1/health")[:2] == (200, {"status": "ok"}):
                    return
            except OSError:
                pass
            time.sleep(0.1)
        logs.seek(0)
        self.fail("Local server failed to start: " + logs.read().decode("utf-8", "replace"))

    @staticmethod
    def stop_server(process):
        if process.poll() is None:
            process.terminate()
            process.wait(timeout=10)

    def request(self, method, path, *, headers=None, body=None):
        with closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=4)) as connection:
            connection.request(method, path, body=body, headers=headers or {})
            response = connection.getresponse()
            payload = response.read()
            if response.getheader("Content-Type", "").startswith("application/json"):
                payload = json.loads(payload)
            return response.status, payload, dict(response.getheaders())

    def test_same_origin_form_and_defensive_request_validation(self):
        payload = json.dumps({"name": "Synthetic loopback project"})
        path = "/api/v1/projects"
        origin = f"http://127.0.0.1:{self.port}"
        response = self.request("POST", path, headers={
            "Origin": origin, "Content-Type": "application/json",
        }, body=payload)
        self.assertEqual(response[0], 201)
        project = response[1]
        self.assertEqual(project["name"], "Synthetic loopback project")
        self.assertEqual(self.request("GET", path)[1], [project])
        self.assertEqual(self.request("GET", f"{path}/{project['id']}")[1], project)
        self.assertEqual(self.request("GET", path + "/other-project")[0], 404)
        self.assertEqual(self.request("GET", path, headers={"Host": "example.invalid"})[0], 400)
        self.assertEqual(self.request("POST", path, headers={
            "Origin": "http://other.invalid", "Content-Type": "application/json",
        }, body=payload)[0], 403)
        self.assertEqual(self.request("POST", path, headers={
            "Origin": origin, "Content-Type": "text/plain",
        }, body=payload)[0], 415)
        self.assertEqual(self.request("POST", path, headers={
            "Origin": origin, "Content-Type": "application/json",
        }, body='{"name":" "}')[:2], (422, {
            "error": {"code": "invalid_request", "message": "One or more request fields are invalid"},
        }))
        self.assertEqual(self.request("GET", path)[1], [project])

    def test_spa_and_api_paths_have_distinct_fallbacks(self):
        status_code, body, headers = self.request("GET", "/projects", headers={"Accept": "text/html"})
        self.assertEqual(status_code, 200)
        self.assertIn(b"Synthetic M01", body)
        self.assertIn("connect-src 'self'", headers["content-security-policy"])
        self.assertEqual(self.request("GET", "/assets/missing.js")[0], 404)
        self.assertEqual(self.request("GET", "/api/v1/missing", headers={"Accept": "text/html"})[:2],
                         (404, {"error": {"code": "not_found", "message": "API route not found"}}))


if __name__ == "__main__":
    unittest.main()
