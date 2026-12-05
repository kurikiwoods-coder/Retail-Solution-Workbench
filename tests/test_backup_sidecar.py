import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from core.backup import CHECKSUM_SIDECAR_MAX_BYTES, backup, restore
from core.database import DatabaseError, migrate


class BackupSidecarTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        database = root / "instance" / "workbench.sqlite3"
        migrate(database)
        self.snapshot = root / "backups" / database.name
        result = backup(database, self.snapshot)
        self.digest = result["sha256"].encode("ascii")
        self.sidecar = self.snapshot.with_suffix(".sqlite3.sha256")
        self.destination = root / "restored" / database.name

    def assert_rejected(self, contents, message="checksum file is invalid"):
        self.sidecar.write_bytes(contents)
        with self.assertRaisesRegex(DatabaseError, message):
            restore(self.snapshot, self.destination)
        self.assertFalse(self.destination.parent.exists())
        self.assertEqual(self.sidecar.read_bytes(), contents)

    def test_valid_digest_with_whitespace_at_limit(self):
        contents = self.digest + b" " * (CHECKSUM_SIDECAR_MAX_BYTES - len(self.digest) - 2) + b"\r\n"
        self.sidecar.write_bytes(contents)
        restored = restore(self.snapshot, self.destination)
        self.assertEqual(restored["source_sha256"], self.digest.decode("ascii"))
        self.assertEqual(restored["integrity"], "ok")
        self.assertEqual(restored["foreign_keys"], "ok")
        self.assertEqual(self.sidecar.read_bytes(), contents)

    def test_empty_sidecar(self):
        self.assert_rejected(b"")

    def test_oversized_sidecar(self):
        self.assert_rejected(self.digest.ljust(CHECKSUM_SIDECAR_MAX_BYTES + 1))

    def test_invalid_encoding(self):
        self.assert_rejected(self.digest[:-1] + b"\xff")

    def test_invalid_digest(self):
        self.assert_rejected(self.digest[:-1] + b"g")

    def test_truncated_digest(self):
        self.assert_rejected(self.digest[:-1])

    def test_incorrect_checksum(self):
        first = b"1" if self.digest.startswith(b"0") else b"0"
        self.assert_rejected(first + self.digest[1:], "checksum does not match")
