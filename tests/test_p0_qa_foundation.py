import json
import socket
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from core.backup import backup, restore
from core.database import connect, migrate, transaction
from core.projects import RecordConflict, create_project, edit_project, list_projects, require_project
import test_m01_backend


class FoundationAuditTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def command(self, *arguments):
        return subprocess.run(
            [sys.executable, "-X", "utf8", "-m", "apps.api", *arguments],
            cwd=test_m01_backend.ROOT, capture_output=True, encoding="utf-8", timeout=20,
        )

    def test_occupied_port_fails_before_opening_data_directory(self):
        data = self.root / "port-conflict"
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            result = self.command(
                "serve", "--port", str(listener.getsockname()[1]), "--data-dir", str(data),
            )
        self.assertNotEqual(result.returncode, 0, result.stderr)
        self.assertFalse(data.exists(), "A failed bind created or migrated the data directory")

    def test_non_ascii_checksum_uses_cli_database_error(self):
        snapshot = self.root / "preexisting-backup.sqlite3"
        snapshot.with_suffix(".sqlite3.sha256").write_bytes(bytes([255]))
        destination = self.root / "restore-target"
        for options, expected in [
            (["--locale", "en-US"], "Workbench operation failed: The backup checksum file is invalid"),
            ([], "工作台操作失败：备份校验和文件无效。"),
        ]:
            result = self.command(
                "restore", "--source", str(snapshot), "--data-dir", str(destination), *options,
            )
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stderr.strip(), expected)
        self.assertFalse(destination.exists())

    def test_concurrent_edit_checks_revision_after_taking_write_lock(self):
        database = self.root / "concurrent.sqlite3"
        migrate(database)
        with transaction(database, write=True) as connection:
            project = create_project(connection, "Synthetic concurrent operator")

        barrier = Barrier(2, timeout=5)

        def edit(scope):
            barrier.wait()
            try:
                with transaction(database, write=True) as connection:
                    return edit_project(connection, project["id"], 1, {"scope": scope})["scope"]
            except RecordConflict as conflict:
                return conflict.code

        scopes = ["Stock transfers", "Replenishment"]
        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(edit, scopes))
        self.assertEqual(results.count("stale_revision"), 1)
        winner = next(result for result in results if result != "stale_revision")
        self.assertIn(winner, scopes)
        with transaction(database) as connection:
            latest = require_project(connection, project["id"])
            self.assertEqual((latest["scope"], latest["revision"]), (winner, 2))

    def test_online_backup_contains_only_committed_transaction(self):
        database = self.root / "online.sqlite3"
        migrate(database)
        with transaction(database, write=True) as connection:
            create_project(connection, "Synthetic committed project")
        snapshot = self.root / "checkpoint.sqlite3"
        with transaction(database, write=True) as connection:
            create_project(connection, "Synthetic project committed later")
            saved = backup(database, snapshot)
        destination = self.root / "restore-target" / "restored.sqlite3"
        restored = restore(snapshot, destination)
        self.assertEqual(restored["source_sha256"], saved["sha256"])
        with closing(connect(destination, "ro")) as connection:
            self.assertEqual(
                [row["name"] for row in list_projects(connection, 10, 0)],
                ["Synthetic committed project"],
            )
        with transaction(database) as connection:
            self.assertEqual(len(list_projects(connection, 10, 0)), 2)


class DirectoryHttpAuditTests(unittest.TestCase):
    setUp = test_m01_backend.HttpFoundationTests.setUp
    stop_server = staticmethod(test_m01_backend.HttpFoundationTests.stop_server)
    request = test_m01_backend.HttpFoundationTests.request

    def submit(self, path, body, method="POST"):
        return self.request(
            method, "/api/v1" + path, headers={"Content-Type": "application/json"},
            body=json.dumps(body),
        )

    def test_directory_names_with_null_return_validation_error(self):
        status, response, _ = self.submit("/customers", {"name": "\x00"})
        self.assertEqual(status, 422)
        self.assertEqual(response["error"]["code"], "invalid_request")
        status, response, _ = self.submit("/projects", {"name": "Synthetic\x00 project"})
        self.assertEqual(status, 422)
        self.assertEqual(response["error"]["code"], "invalid_request")
        _, project, _ = self.submit("/projects", {"name": "Synthetic project"})
        stakeholders = f"/projects/{project['id']}/stakeholders"
        status, response, _ = self.submit(stakeholders, {"name": "Synthetic\x00 lead"})
        self.assertEqual(status, 422)
        self.assertEqual(response["error"]["code"], "invalid_request")
        self.assertEqual(self.request("GET", "/api/v1" + stakeholders)[1], [])

    def test_directory_boundaries_and_stable_pages(self):
        status, customer, _ = self.submit("/customers", {"name": "  " + "零" * 100 + "  "})
        self.assertEqual(status, 201)
        self.assertEqual(customer["name"], "零" * 100)
        self.assertEqual(self.submit("/customers", {"name": "零" * 101})[0], 422)
        for count in (True, 0, 1_000_001, "50", 1.5):
            with self.subTest(store_count=count):
                self.assertEqual(self.submit("/projects", {
                    "name": "Synthetic invalid project", "store_count": count,
                })[0], 422)
        project_ids = []
        for name in ("Synthetic A", "Synthetic B", "Synthetic C"):
            status, project, _ = self.submit("/projects", {
                "name": name, "customer_id": customer["id"], "store_count": 1_000_000,
            })
            self.assertEqual(status, 201)
            project_ids.append(project["id"])
        paged_ids = []
        for offset in range(4):
            status, records, _ = self.request("GET", f"/api/v1/projects?limit=1&offset={offset}")
            self.assertEqual(status, 200)
            paged_ids.extend(row["id"] for row in records)
        self.assertEqual(paged_ids, list(reversed(project_ids)))


if __name__ == "__main__":
    unittest.main()
