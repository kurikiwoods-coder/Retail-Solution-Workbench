from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from hashlib import sha256
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier, Event
from time import monotonic, sleep
from uuid import uuid4
import json
import socket
import subprocess
import sys
import unittest
from unittest.mock import patch

import uvicorn

if __name__ == "__main__":
    test_directory = Path(__file__).resolve().parent
    sys.path[:0] = [str(test_directory), str(test_directory.parent)]

from core.backup import backup, restore
from core.database import migrate, transaction
from core.knowledge_candidates import run
from apps.api.config import Settings
from apps.api.main import create_app
from apps.api import projects as project_routes
from core.projects import create_project
from core.write_operations import WriteOperation
from gate1_load_recovery import seed, server


def call(port, method, path, body=None, *, operation=None, locale="en-US"):
    headers = {"Accept-Language": locale, "Content-Type": "application/json"}
    if operation is not None:
        headers["Write-Operation-ID"] = operation
    with closing(HTTPConnection("127.0.0.1", port, timeout=15)) as client:
        client.request(method, f"/api/v1{path}", None if body is None else json.dumps(body), headers)
        response = client.getresponse()
        return response.status, json.loads(response.read())


class WriteOperationTests(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name)
        self.data = self.root / "source"
        self.database = self.data / "workbench.sqlite3"

    def expect(self, port, method, path, body=None, *, status=200, **kwargs):
        actual, result = call(port, method, path, body, **kwargs)
        self.assertEqual(status, actual, result)
        return result

    def concurrent(self, port, method, calls):
        ready = Barrier(len(calls), timeout=5)

        def send(path, body, operation):
            ready.wait()
            return call(port, method, path, body, operation=operation)

        with ThreadPoolExecutor(max_workers=len(calls)) as clients:
            requests = [clients.submit(send, *request) for request in calls]
            return sorted((future.result(timeout=20) for future in requests), key=lambda result: result[0])

    def test_duplicate_creation_localized_conflict_and_distinct_identity(self):
        operation = str(uuid4())
        receipt_path = "/write-operations/" + operation
        fields = {"name": "Synthetic duplicate create"}
        with server(self.data) as port:
            self.expect(port, "GET", receipt_path, status=404)
            first, second = self.concurrent(port, "POST", [("/customers", fields, operation)] * 2)
            self.assertEqual((201, 409), (first[0], second[0]))
            self.assertEqual("operation_committed", second[1]["error"]["code"])
            resource_id = first[1]["id"]
            self.assertEqual(
                {"state": "committed", "resource_id": resource_id, "revision": 1},
                self.expect(port, "GET", receipt_path),
            )
            conflict = self.expect(port, "POST", "/customers", {"name": "Changed"},
                                   operation=operation, locale="zh-CN", status=409)["error"]
            self.assertEqual({"code": "operation_conflict", "message": "此写入标识已关联其他请求。"}, conflict)
            self.expect(port, "POST", "/customers", fields, operation="invalid", status=422)
            other = self.expect(port, "POST", "/customers", fields, operation=str(uuid4()), status=201)
            self.assertNotEqual(resource_id, other["id"])
        with transaction(self.database) as connection:
            self.assertEqual(2, connection.execute("SELECT count(*) FROM customers").fetchone()[0])
            self.assertEqual(2, connection.execute("SELECT count(*) FROM write_operations").fetchone()[0])

    def test_parallel_stale_patch_and_independent_records(self):
        with server(self.data) as port:
            projects = [self.expect(port, "POST", "/projects", {"name": name}, status=201)
                        for name in ("One", "Two")]
            first, second = [f"/projects/{project['id']}" for project in projects]
            operations = [str(uuid4()) for _ in range(2)]
            changes = [{"revision": 1, "scope": scope} for scope in ("Pilot A", "Pilot B")]
            winner, loser = self.concurrent(port, "PATCH", [(first, *change) for change in zip(changes, operations)])
            self.assertEqual((200, 409), (winner[0], loser[0]))
            self.assertEqual("stale_revision", loser[1]["error"]["code"])
            expected = winner[1]["scope"]
            self.assertEqual(expected, self.expect(port, "GET", first)["scope"])
            receipt_states = [call(port, "GET", "/write-operations/" + operation)[0] for operation in operations]
            self.assertEqual([200, 404], sorted(receipt_states))
            advanced = self.concurrent(port, "PATCH", [
                (first, {"revision": 2, "scope": "First record"}, str(uuid4())),
                (second, {"revision": 1, "scope": "Second record"}, str(uuid4())),
            ])
            self.assertEqual([200, 200], [result[0] for result in advanced])
        with transaction(self.database) as connection:
            self.assertEqual(
                [("One", "First record", 3), ("Two", "Second record", 2)],
                [tuple(row) for row in connection.execute("SELECT name, scope, revision FROM projects ORDER BY name")],
            )

    def test_parallel_approval_restart_and_verified_backup(self):
        fixture, _ = seed(self.database)
        path = f"/projects/{fixture['project_id']}/exports"
        operation, draft_operation = str(uuid4()), str(uuid4())
        fields = {"reviewer": "Synthetic owner", "reason": "Checked source and figures"}
        with server(self.data) as port:
            parent = self.expect(port, "POST", path, fixture["input"], operation=draft_operation, status=201)
            approval = f"{path}/{parent['id']}/approve"
            first, replay = self.concurrent(port, "POST", [(approval, fields, operation)] * 2)
            self.assertEqual((201, 409), (first[0], replay[0]))
            self.assertEqual("operation_committed", replay[1]["error"]["code"])
            approved_id = first[1]["id"]
        with server(self.data) as port:
            receipt = self.expect(port, "GET", "/write-operations/" + operation)
            self.assertEqual({"state": "committed", "resource_id": approved_id, "revision": 2}, receipt)
            self.expect(port, "POST", approval, fields, operation=operation, status=409)
        snapshot = self.root / "backups" / "checkpoint.sqlite3"
        recovery = self.root / "recovery"
        backup_result = backup(self.database, snapshot)
        restored = restore(snapshot, recovery / self.database.name)
        self.assertEqual(backup_result["sha256"], restored["source_sha256"])
        with server(recovery) as port:
            self.assertEqual(receipt, self.expect(port, "GET", "/write-operations/" + operation))
            files = self.expect(port, "GET", f"{path}/{approved_id}")["files"]
            self.assertTrue(files)
            self.expect(port, "POST", approval, fields, operation=operation, status=409)
        with transaction(recovery / self.database.name) as connection:
            self.assertEqual(1, connection.execute(
                "SELECT count(*) FROM report_exports WHERE series_id = ? AND status = 'APPROVED'", (parent["id"],),
            ).fetchone()[0])
            self.assertEqual(2, connection.execute("SELECT count(*) FROM write_operations").fetchone()[0])

    def test_provider_receipt_prevents_reexecution_after_restart(self):
        operation = str(uuid4())
        with server(self.data) as port:
            project = self.expect(port, "POST", "/projects", {"name": "Provider fixture"}, status=201)
            path = f"/projects/{project['id']}/knowledge/runs"
            fields = {"task": "REQUIREMENT", "query": "Synthetic input", "authorized": True}
            run = self.expect(port, "POST", path, fields, operation=operation, status=201)
        with server(self.data) as port:
            replay = self.expect(port, "POST", path, fields, operation=operation, status=409)
            self.assertEqual("operation_committed", replay["error"]["code"])
            receipt = self.expect(port, "GET", "/write-operations/" + operation)
            self.assertEqual(run["id"], receipt["resource_id"])
            self.assertEqual([run], self.expect(port, "GET", path))

    def test_pending_provider_does_not_repeat_external_stage(self):
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            project = create_project(connection, "Provider pause fixture")
        with server(self.data) as port:
            operation_id = str(uuid4())
            entered, release = Event(), Event()
            fields = {"task": "REQUIREMENT", "query": "Synthetic input", "authorized": True}
            operation_path = f"/write-operations/{operation_id}"
            runs_path = f"/projects/{project['id']}/knowledge/runs"

            def paused_generation(*args):
                entered.set()
                if not release.wait(timeout=10):
                    raise TimeoutError("Provider fixture was not released")
                return "DISABLED", "no_provider", []

            with (
                patch("core.knowledge_candidates._generate", side_effect=paused_generation) as provider,
                ThreadPoolExecutor(max_workers=1) as task,
            ):
                raw_digest = sha256(json.dumps(fields).encode()).hexdigest()
                envelope = json.dumps(["POST", "/api/v1" + runs_path, raw_digest, "en-US"])
                operation = WriteOperation(operation_id, sha256(envelope.encode()).hexdigest())
                active = task.submit(
                    run, self.database, project["id"],
                    {**fields, "requirement_id": None, "requirement_revision": None}, None, "",
                    locale="en-US", operation=operation,
                )
                try:
                    self.assertTrue(entered.wait(timeout=5))
                    self.assertEqual("pending", self.expect(port, "GET", operation_path)["state"])
                    response = self.expect(port, "POST", runs_path, fields, operation=operation_id, status=409)
                    self.assertEqual("operation_pending", response["error"]["code"])
                    self.assertEqual([], self.expect(port, "GET", runs_path))
                finally:
                    release.set()
                result = active.result(timeout=10)
                self.assertEqual(1, provider.call_count)
            self.assertEqual(result["id"], self.expect(port, "GET", operation_path)["resource_id"])
            self.assertEqual([result], self.expect(port, "GET", runs_path))

    def test_abrupt_exit_before_during_and_after_transaction(self):
        for phase in ("before", "during", "after", "response"):
            with self.subTest(phase=phase):
                operation = str(uuid4())
                signal = self.root / f"{phase}.ready"
                with socket.socket() as listener:
                    listener.bind(("127.0.0.1", 0))
                    port = listener.getsockname()[1]
                with (self.root / f"{phase}.log").open("w+b") as logs:
                    with subprocess.Popen(
                        [sys.executable, "-B", __file__, "--worker", str(self.data), str(port), str(signal), phase],
                        stdin=subprocess.DEVNULL, stdout=logs, stderr=subprocess.STDOUT,
                    ) as worker, ThreadPoolExecutor(max_workers=1) as client:
                        try:
                            deadline = monotonic() + 10
                            while True:
                                self.assertIsNone(worker.poll())
                                try:
                                    self.expect(port, "GET", "/health")
                                    break
                                except OSError:
                                    self.assertLess(monotonic(), deadline)
                                    sleep(0.05)
                            sending = client.submit(
                                call, port, "POST", "/customers", {"name": phase}, operation=operation,
                            )
                            deadline = monotonic() + 10
                            while not signal.exists():
                                self.assertIsNone(worker.poll())
                                self.assertFalse(sending.done())
                                self.assertLess(monotonic(), deadline)
                                sleep(0.05)
                            self.assertFalse(sending.done())
                        finally:
                            worker.kill()
                            worker.wait(timeout=10)
                        with self.assertRaises(OSError):
                            sending.result(timeout=5)
                committed_phases = ["after", "response"]
                committed = phase in committed_phases
                with server(self.data) as port:
                    self.expect(port, "GET", "/write-operations/" + operation, status=200 if committed else 404)
                    data = self.expect(port, "GET", "/customers")
                    self.assertEqual(committed_phases[:committed_phases.index(phase) + 1] if committed else [],
                                     sorted(record["name"] for record in data))


def interrupted_server(data_directory, port, signal, phase):
    app = create_app(Settings(data_directory))
    transaction_before = project_routes.write_transaction
    customer_before = project_routes.projects.create_customer
    paused = Event()

    def stop_at_checkpoint():
        signal.touch()
        if not paused.wait(timeout=30):
            raise RuntimeError("Expected the test parent to interrupt this process")

    @contextmanager
    def instrumented_transaction(request, **options):
        if phase == "before":
            stop_at_checkpoint()
        with transaction_before(request, **options) as write:
            yield write
        if phase == "after":
            stop_at_checkpoint()

    def instrumented_create(*args, **options):
        result = customer_before(*args, **options)
        if phase == "during":
            stop_at_checkpoint()
        return result

    async def observe_response(scope, receive, send):
        async def instrumented_send(message):
            if (scope.get("path") == "/api/v1/customers" and scope.get("method") == "POST"
                    and message["type"] == "http.response.start" and phase == "response"):
                stop_at_checkpoint()
            await send(message)
        await app(scope, receive, instrumented_send)

    with (
        patch.object(project_routes, "write_transaction", instrumented_transaction),
        patch.object(project_routes.projects, "create_customer", instrumented_create),
    ):
        uvicorn.run(observe_response, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__" and sys.argv[1:2] == ["--worker"]:
    interrupted_server(Path(sys.argv[2]), int(sys.argv[3]), Path(sys.argv[4]), sys.argv[5])
