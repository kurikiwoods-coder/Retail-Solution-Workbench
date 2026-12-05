import asyncio
from base64 import b64encode
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from apps.api.config import Settings
from apps.api.main import create_app
from core.database import migrate, transaction


class JsonBodyLimitTests(unittest.IsolatedAsyncioTestCase):
    limit = 96
    projects_path = "/api/v1/projects"

    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.settings = Settings(data_dir=Path(folder.name), json_body_limit=self.limit)
        migrate(self.settings.database)
        self.app = create_app(self.settings)

    @staticmethod
    def encode(payload):
        return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    def project_body(self, name, size=None):
        encoded = self.encode({"name": name})
        return encoded if size is None else encoded.ljust(size, b" ")

    async def post(self, path, chunks, *, content_length=None):
        authority = b"127.0.0.1:8765"
        headers = [(b"host", authority), (b"origin", b"http://" + authority),
                   (b"content-type", b"application/json; charset=utf-8")]
        if content_length is not None:
            headers.append((b"content-length", str(content_length).encode("ascii")))
        scope = {
            "type": "http", "asgi": {"version": "3.0", "spec_version": "2.4"},
            "http_version": "1.1", "method": "POST", "scheme": "http",
            "path": path, "raw_path": path.encode("ascii"), "root_path": "", "query_string": b"",
            "headers": headers, "server": ("127.0.0.1", 8765), "client": ("127.0.0.1", 40000),
        }
        incoming = iter({"type": "http.request", "body": chunk, "more_body": index + 1 < len(chunks)}
                        for index, chunk in enumerate(chunks))
        outgoing = []

        async def receive():
            message = next(incoming, None)
            if message is None:
                await asyncio.Future()
            return message

        async def send(message):
            outgoing.append(message)

        await asyncio.wait_for(self.app(scope, receive, send), timeout=5)
        start, *messages = outgoing
        self.assertEqual(start["type"], "http.response.start")
        body = b"".join(message.get("body", b"") for message in messages
                        if message["type"] == "http.response.body")
        return start["status"], json.loads(body)

    def project_names(self):
        with transaction(self.settings.database) as connection:
            return [row[0] for row in connection.execute("SELECT name FROM projects ORDER BY name")]

    def assert_limited(self, status, response):
        self.assertEqual(status, 413)
        self.assertEqual(response["error"]["code"], "request_too_large")

    async def test_normal_json_is_persisted(self):
        body = self.project_body("Local project")
        status, response = await self.post(self.projects_path, [body], content_length=len(body))
        self.assertEqual((status, response["name"]), (201, "Local project"))
        self.assertEqual(self.project_names(), ["Local project"])

    async def test_exact_limit_is_accepted(self):
        body = self.project_body("Exact length", self.limit)
        self.assertEqual(len(body), self.limit)
        status, response = await self.post(self.projects_path, [body], content_length=len(body))
        self.assertEqual((status, response["name"]), (201, "Exact length"))

    async def test_one_byte_over_does_not_mutate_database(self):
        body = self.project_body("Over length", self.limit + 1)
        self.assertEqual(len(body), self.limit + 1)
        status, response = await self.post(self.projects_path, [body], content_length=len(body))
        self.assert_limited(status, response)
        self.assertEqual(self.project_names(), [])

    async def test_without_content_length_counts_all_chunks(self):
        accepted = self.project_body("Without length", self.limit)
        status, response = await self.post(self.projects_path, [accepted[:32], accepted[32:]])
        self.assertEqual((status, response["name"]), (201, "Without length"))
        refused = self.project_body("Second project", self.limit + 1)
        status, response = await self.post(self.projects_path, [refused[:48], refused[48:96], refused[96:]])
        self.assert_limited(status, response)
        self.assertEqual(self.project_names(), ["Without length"])

    async def test_content_length_metadata_does_not_replace_byte_count(self):
        compact = self.project_body("Body measured")
        framed_body = compact.ljust(self.limit + 1, b" ")
        status, response = await self.post(self.projects_path, [compact, framed_body[len(compact):]],
                                           content_length=len(compact))
        self.assert_limited(status, response)
        self.assertEqual(self.project_names(), [])

    async def test_utf8_multibyte_content_uses_byte_length(self):
        name = "仓库库存核对"
        body = self.project_body(name, self.limit)
        first_character = body.index("仓".encode("utf-8"))
        split = first_character + 1
        chunks = [body[:split], body[split:]]
        status, response = await self.post(self.projects_path, chunks, content_length=len(body))
        self.assertEqual((status, response["name"]), (201, name))
        self.assertLess(len((body + b" ").decode("utf-8")), self.limit)
        status, response = await self.post(self.projects_path, [*chunks, b" "], content_length=len(body) + 1)
        self.assert_limited(status, response)
        self.assertEqual(self.project_names(), [name])

    async def test_document_create_and_revision_keep_upload_budget(self):
        status, project = await self.post(self.projects_path, [self.project_body("Local documents")])
        self.assertEqual(status, 201)
        path = f"{self.projects_path}/{project['id']}/knowledge/documents"
        payload = {
            "title": "仓库进货记录", "file_name": "stock.txt",
            "file_base64": b64encode("记录库存和盘点结果。".encode("utf-8")).decode("ascii"),
        }
        initial = self.encode(payload)
        self.assertGreater(len(initial), self.limit)
        status, created = await self.post(path, [initial], content_length=len(initial))
        self.assertEqual(status, 201)
        self.assertEqual(created["revision"], 1)

        revision = self.encode({**payload, "title": "更新库存盘点记录", "revision": 1})
        self.assertGreater(len(revision), self.limit)
        status, updated = await self.post(f"{path}/{created['id']}/revisions", [revision])
        self.assertEqual(status, 201)
        self.assertEqual(updated["revision"], 2)


if __name__ == "__main__":
    unittest.main()
