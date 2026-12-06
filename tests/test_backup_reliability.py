import errno
import json
import os
import shutil
import sqlite3
import stat
import subprocess
import sys
import time
import unittest
from base64 import b64encode
from contextlib import closing
from hashlib import file_digest, sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from core import database, knowledge, projects
from core import backup as operations
from core.backup_staging import MANIFEST, sidecar
from core.local_paths import filesystem_path


ATTACHMENT = "盘点 recovery check\r\n".encode("utf-8")


def digest(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def worker(operation, source, destination, checkpoint, signal):
    def pause():
        signal.touch()
        if sys.stdin.buffer.read(1) != b"1":
            raise RuntimeError("Test process was not released")

    def intercept(original, before=False, condition=lambda *args: True):
        def wrapped(*args, **kwargs):
            if before and condition(*args):
                pause()
            result = original(*args, **kwargs)
            if not before and condition(*args):
                pause()
            return result
        return wrapped

    capture = operations._capture
    if checkpoint in ("before-snapshot", "after-snapshot"):
        operations._capture = intercept(capture, before=checkpoint == "before-snapshot")
    elif checkpoint == "during-snapshot":
        class PausedSource:
            def __init__(self, connection):
                self.connection = connection

            def close(self):
                self.connection.close()

            def backup(self, destination, **kwargs):
                paused = False

                def progress(status, remaining, total):
                    nonlocal paused
                    if not paused and status == sqlite3.SQLITE_OK and 0 < remaining < total:
                        paused = True
                        pause()
                self.connection.backup(destination, pages=1, progress=progress)

        original_connect = operations.connect
        operations.connect = lambda *args: PausedSource(original_connect(*args))
    elif checkpoint == "during-integrity":
        original_connect = database.connect

        def connect(*args):
            connection = original_connect(*args)
            checking = paused = False

            def trace(sql):
                nonlocal checking
                checking = sql == "PRAGMA integrity_check"

            def progress():
                nonlocal paused
                if checking and not paused:
                    paused = True
                    pause()
                return 0

            connection.set_trace_callback(trace)
            connection.set_progress_handler(progress, 100)
            return connection

        database.connect = connect
    elif checkpoint == "during-hash":
        original_digest = operations.hashlib.file_digest

        def read_prefix(stream, algorithm):
            if len(stream.read(4096)) != 4096:
                raise RuntimeError("Missing test snapshot data")
            pause()
            stream.seek(0)
            return original_digest(stream, algorithm)

        operations.hashlib.file_digest = read_prefix
    elif checkpoint == "during-copy":
        original_copy = operations.shutil.copyfileobj

        def interrupted_copy(incoming, outgoing):
            outgoing.write(incoming.read(4096))
            outgoing.flush()
            pause()
            return original_copy(incoming, outgoing)

        operations.shutil.copyfileobj = interrupted_copy
    elif checkpoint == "before-backup-publication":
        operations._publish_backup = intercept(operations._publish_backup, before=True)
    elif checkpoint in ("between-backup-links", "after-backup-publication"):
        name = sidecar(destination).name if checkpoint == "between-backup-links" else destination.name
        operations.os.link = intercept(os.link, condition=lambda incoming, target: target.name == name)
    elif checkpoint == "backup-cleanup":
        Path.unlink = intercept(Path.unlink, condition=lambda path: path.name == MANIFEST)
    elif checkpoint in ("before-restore-publication", "after-restore-publication"):
        operations.publish_directory = intercept(
            operations.publish_directory, before=checkpoint == "before-restore-publication"
        )

    if operation == "checkpoint":
        with closing(database.connect(source)) as connection:
            connection.execute("PRAGMA wal_checkpoint(PASSIVE)")
        with database.transaction(source, write=True) as connection:
            projects.create_project(connection, "Concurrent writer committed")
        return
    run = operations.backup if operation == "backup" else operations.restore
    try:
        print(json.dumps(run(source, destination)))
    except FileExistsError:
        print("destination already exists", file=sys.stderr)
        raise SystemExit(3)


class BackupReliabilityTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.source = self.root / "source" / "workbench.sqlite3"
        self.snapshot = self.root / "snapshots" / "workbench.sqlite3"
        self.snapshot.parent.mkdir()
        self.restored = self.root / "restored" / self.source.name
        self.processes = []
        self.addCleanup(self.stop_workers)
        database.migrate(self.source)
        with database.transaction(self.source, write=True) as connection:
            project = projects.create_project(connection, "Recovery test project")["id"]
            knowledge.create_document(connection, project, {
                "title": "Synthetic stock note",
                "file_name": "库存.txt",
                "file_base64": b64encode(ATTACHMENT).decode("ascii"),
                "provider_eligible": False,
            })

    def stop_workers(self):
        for process in self.processes:
            if process.poll() is None:
                process.kill()
            process.communicate(timeout=10)

    def start_worker(self, operation, source, destination, checkpoint=""):
        signal = self.root / f"worker-{len(self.processes)}.signal"
        process = subprocess.Popen(
            [sys.executable, "-B", "-m", "tests.test_backup_reliability",
             operation, str(source), str(destination), checkpoint, str(signal)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        self.processes.append(process)
        if checkpoint:
            deadline = time.monotonic() + 10
            while not signal.exists():
                if process.poll() is not None:
                    self.fail(f"{checkpoint} not reached: {process.communicate()!r}")
                if time.monotonic() > deadline:
                    self.fail(f"{checkpoint} did not complete in time")
                time.sleep(0.01)
        return process

    def finish_worker(self, process, *, expected=0):
        stdout, stderr = process.communicate(b"1", timeout=10)
        self.assertEqual(process.returncode, expected, (stdout, stderr))
        return stdout

    def hard_stop(self, process):
        process.kill()
        process.communicate(timeout=10)
        self.assertNotEqual(process.returncode, 0)

    def assert_valid(self, database_path):
        self.assertEqual(database.inspect_database(database_path)["integrity"], "ok")
        with database.transaction(database_path) as connection:
            content, attachment_hash = connection.execute("SELECT content, sha256 FROM knowledge_attachments").fetchone()
            self.assertEqual(content, ATTACHMENT)
            self.assertEqual(attachment_hash, sha256(ATTACHMENT).hexdigest())
            text, citation_hash = connection.execute("SELECT text, sha256 FROM knowledge_chunks").fetchone()
            self.assertEqual(citation_hash, sha256(text.encode("utf-8")).hexdigest())

    def assert_pair(self, snapshot):
        self.assert_valid(snapshot)
        self.assertEqual(sidecar(snapshot).read_text(encoding="ascii").strip(), digest(snapshot))

    def test_forced_backup_termination_and_restart_recovery(self):
        initial = digest(self.source)
        old = self.snapshot.with_name("old.sqlite3")
        operations.backup(self.source, old)
        old_hashes = (digest(old), digest(sidecar(old)))
        checkpoints = (
            "before-snapshot", "during-snapshot", "after-snapshot", "during-integrity",
            "during-hash", "before-backup-publication", "between-backup-links",
            "after-backup-publication", "backup-cleanup",
        )
        for checkpoint in checkpoints:
            with self.subTest(checkpoint=checkpoint):
                snapshot = self.snapshot.with_name(f"{checkpoint}.sqlite3")
                process = self.start_worker("backup", self.source, snapshot, checkpoint)
                self.hard_stop(process)
                self.assertEqual(digest(self.source), initial)
                self.assert_valid(self.source)
                self.assertEqual((digest(old), digest(sidecar(old))), old_hashes)
                owned, = self.snapshot.parent.glob(".workbench-backup-*")
                self.assertTrue((owned / "owner.json").exists())
                committed = checkpoint in ("after-backup-publication", "backup-cleanup")
                self.assertEqual(snapshot.exists(), committed)
                self.assertEqual(sidecar(snapshot).exists(), committed or checkpoint == "between-backup-links")
                if committed:
                    self.assert_pair(snapshot)
                retry = self.start_worker("backup", self.source, snapshot)
                self.finish_worker(retry, expected=3 if committed else 0)
                self.assertFalse(owned.exists())
                self.assert_pair(snapshot)
                restored = self.root / checkpoint / self.source.name
                restart = self.start_worker("restore", snapshot, restored)
                self.finish_worker(restart)
                self.assert_valid(restored)
                self.assertEqual(digest(self.source), initial)

    def test_forced_restore_termination_and_retry(self):
        operations.backup(self.source, self.snapshot)
        original = (digest(self.source), digest(self.snapshot), digest(sidecar(self.snapshot)))
        for checkpoint in ("during-copy", "during-hash", "during-integrity",
                           "before-restore-publication", "after-restore-publication"):
            with self.subTest(checkpoint=checkpoint):
                destination = self.root / checkpoint / self.source.name
                process = self.start_worker("restore", self.snapshot, destination, checkpoint)
                self.hard_stop(process)
                self.assert_valid(self.source)
                self.assert_pair(self.snapshot)
                owned, = self.root.glob(".workbench-restore-*")
                committed = checkpoint == "after-restore-publication"
                self.assertEqual(destination.parent.exists(), committed)
                restart = self.start_worker("restore", self.snapshot, destination)
                self.finish_worker(restart, expected=3 if committed else 0)
                self.assertFalse(owned.exists())
                self.assert_valid(destination)
                self.assertEqual((digest(self.source), digest(self.snapshot), digest(sidecar(self.snapshot))), original)

    def test_concurrent_backup_publishers_and_leases(self):
        first = self.start_worker("backup", self.source, self.snapshot, "before-backup-publication")
        first_stage, = self.snapshot.parent.glob(".workbench-backup-*")
        second = self.start_worker("backup", self.source, self.snapshot, "before-backup-publication")
        other = self.snapshot.with_name("independent.sqlite3")
        third = self.start_worker("backup", self.source, other, "before-backup-publication")
        self.assertTrue(first_stage.exists())
        self.finish_worker(third)
        self.finish_worker(second)
        winner = digest(self.snapshot)
        self.finish_worker(first, expected=3)
        self.assertEqual(digest(self.snapshot), winner)
        self.assert_pair(self.snapshot)
        self.assert_pair(other)
        self.assertFalse(list(self.snapshot.parent.glob(".workbench-*")))

    def test_live_reader_writer_and_checkpoint_in_wal_mode(self):
        with closing(database.connect(self.source)) as keeper:
            self.assertEqual(keeper.execute("PRAGMA journal_mode = WAL").fetchone()[0], "wal")
            keeper.execute("SELECT COUNT(*) FROM projects").fetchone()
            with database.transaction(self.source, write=True) as connection:
                projects.create_project(connection, "Committed before snapshot")
            wal = self.source.with_name(f"{self.source.name}-wal")
            self.assertGreater(wal.stat().st_size, 0)
            original_main = digest(self.source)
            original_wal = digest(wal)
            checkpoint = self.root / "committed.sqlite3"
            operations.backup(self.source, checkpoint)
            self.assertEqual(digest(self.source), original_main)
            self.assertEqual(digest(wal), original_wal)
            with closing(database.connect(checkpoint, "ro")) as connection:
                self.assertEqual(connection.execute("PRAGMA journal_mode").fetchone()[0], "delete")
            with database.transaction(checkpoint) as connection:
                self.assertEqual(connection.execute("SELECT COUNT(*) FROM projects").fetchone()[0], 2)
            taking_snapshot = self.start_worker("backup", self.source, self.snapshot, "during-snapshot")
            with database.transaction(self.source) as reader:
                self.assertEqual(reader.execute("SELECT COUNT(*) FROM projects").fetchone()[0], 2)
                writer = self.start_worker("checkpoint", self.source, self.snapshot)
                self.finish_worker(writer)
                self.assertEqual(reader.execute("SELECT COUNT(*) FROM projects").fetchone()[0], 2)
            self.finish_worker(taking_snapshot)
            self.assert_pair(self.snapshot)
            with database.transaction(self.snapshot) as connection:
                names = {row[0] for row in connection.execute("SELECT name FROM projects")}
                self.assertTrue({"Recovery test project", "Committed before snapshot"} <= names)
                self.assertIn(len(names), (2, 3))
            operations.restore(self.snapshot, self.restored)
            self.assert_valid(self.restored)
            with database.transaction(self.restored) as connection:
                self.assertEqual({row[0] for row in connection.execute("SELECT name FROM projects")}, names)

    def test_concurrent_restore_access_and_directory_race(self):
        operations.backup(self.source, self.snapshot)
        first = self.start_worker("restore", self.snapshot, self.restored, "before-restore-publication")
        first_stage, = self.root.glob(".workbench-restore-*")
        with self.assertRaises(sqlite3.OperationalError):
            database.connect(self.restored)
        second = self.start_worker("restore", self.snapshot, self.restored, "before-restore-publication")
        self.assertTrue(first_stage.exists())
        self.finish_worker(second)
        recovered = digest(self.restored)
        self.finish_worker(first, expected=3)
        self.assertEqual(digest(self.restored), recovered)
        self.assert_valid(self.restored)
        self.assertFalse(list(self.root.glob(".workbench-restore-*")))
        other = self.root / "concurrent creator" / self.source.name
        process = self.start_worker("restore", self.snapshot, other, "before-restore-publication")
        other.parent.mkdir()
        self.finish_worker(process, expected=3)
        self.assertEqual(list(other.parent.iterdir()), [])

    def test_unknown_staging_and_existing_user_data_are_preserved(self):
        process = self.start_worker("backup", self.source, self.snapshot, "after-snapshot")
        stage, = self.snapshot.parent.glob(".workbench-*")
        self.hard_stop(process)
        unrecognized = stage / "user-data.txt"
        unrecognized.write_bytes(b"preserved")
        with self.assertLogs("core.backup_staging", level="WARNING"):
            operations.backup(self.source, self.snapshot)
        self.assertEqual(unrecognized.read_bytes(), b"preserved")
        before = (digest(self.snapshot), digest(sidecar(self.snapshot)))
        with self.assertLogs("core.backup_staging", level="WARNING"), self.assertRaises(FileExistsError):
            operations.backup(self.source, self.snapshot)
        self.assertEqual((digest(self.snapshot), digest(sidecar(self.snapshot))), before)
        self.restored.parent.mkdir()
        existing = self.restored.parent / "keep.txt"
        existing.write_bytes(b"untouched")
        with self.assertRaises(FileExistsError):
            operations.restore(self.snapshot, self.restored)
        self.assertEqual(existing.read_bytes(), b"untouched")
        self.assertFalse(self.restored.exists())

    def test_final_file_race_preserves_existing_bytes_and_rolls_back_sidecar(self):
        worker = self.start_worker("backup", self.source, self.snapshot, "between-backup-links")
        self.snapshot.write_bytes(b"existing file")
        self.finish_worker(worker, expected=3)
        self.assertEqual(self.snapshot.read_bytes(), b"existing file")
        self.assertFalse(sidecar(self.snapshot).exists())

    def test_copy_storage_failure_cleans_staging_and_preserves_backup(self):
        operations.backup(self.source, self.snapshot)
        before = (digest(self.snapshot), digest(sidecar(self.snapshot)))

        def storage_full(incoming, outgoing):
            outgoing.write(incoming.read(4096))
            raise OSError(errno.ENOSPC, "Test-only storage failure")

        with patch.object(operations.shutil, "copyfileobj", storage_full), self.assertRaises(OSError) as failure:
            operations.restore(self.snapshot, self.restored)
        self.assertEqual(failure.exception.errno, errno.ENOSPC)
        self.assertFalse(self.restored.parent.exists())
        self.assertFalse(list(self.root.glob(".workbench-*")))
        self.assertEqual((digest(self.snapshot), digest(sidecar(self.snapshot))), before)
        operations.restore(self.snapshot, self.restored)
        self.assert_valid(self.restored)

    def test_corrupt_attachments_citations_and_sqlite_are_not_published(self):
        for table, trigger, column, value, name in (
            ("knowledge_attachments", "knowledge_attachments_no_update", "content", b"changed", "attachment"),
            ("knowledge_chunks", "knowledge_chunks_no_update", "text", "changed", "citation"),
            (None, None, None, None, "SQLite"),
        ):
            with self.subTest(name=name):
                corrupt = self.root / f"{name}.sqlite3"
                corrupt.write_bytes(self.source.read_bytes())
                if table:
                    with database.transaction(corrupt, write=True) as connection:
                        connection.execute(f"DROP TRIGGER {trigger}")
                        connection.execute(f"UPDATE {table} SET {column} = ?", (value,))
                    with self.assertRaisesRegex(database.DatabaseError, name):
                        operations.backup(corrupt, self.snapshot)
                else:
                    corrupt.write_bytes(b"not a database")
                    with self.assertRaises(sqlite3.DatabaseError):
                        operations.backup(corrupt, self.snapshot)
                self.assertFalse(self.snapshot.exists())
                self.assertFalse(sidecar(self.snapshot).exists())
                sidecar(corrupt).write_text(digest(corrupt), encoding="ascii")
                with self.assertRaises((database.DatabaseError, sqlite3.DatabaseError)):
                    operations.restore(corrupt, self.restored)
                self.assertFalse(self.restored.parent.exists())

    def test_long_unicode_and_space_paths(self):
        self.addCleanup(shutil.rmtree, filesystem_path(self.root), ignore_errors=True)
        deep = self.root.joinpath(*(["长路径 Windows backup staging"] * 10), "本地 备份.sqlite3")
        target = deep.parent / "恢复 数据" / self.source.name
        operations.backup(self.source, deep)
        operations.restore(deep, target)
        self.assertGreater(len(str(deep)), 260)
        self.assert_pair(filesystem_path(deep))
        self.assert_valid(filesystem_path(target))
        if os.name != "nt":
            self.assertEqual(deep.stat().st_mode & 0o777, 0o600)
            self.assertEqual(target.parent.stat().st_mode & 0o777, 0o700)

    def test_read_only_and_locked_input_or_existing_destination(self):
        operations.backup(self.source, self.snapshot)
        expected = digest(self.snapshot), digest(sidecar(self.snapshot))
        original_mode = self.snapshot.stat().st_mode
        self.snapshot.chmod(stat.S_IREAD)
        self.addCleanup(self.snapshot.chmod, original_mode)
        with self.assertRaises(FileExistsError):
            operations.backup(self.source, self.snapshot)
        operations.restore(self.snapshot, self.restored)
        self.assert_valid(self.restored)
        self.assertEqual((digest(self.snapshot), digest(sidecar(self.snapshot))), expected)

    def test_inaccessible_parent_preserves_independent_backup(self):
        operations.backup(self.source, self.snapshot)
        expected = digest(self.snapshot), digest(sidecar(self.snapshot))
        parent = self.root / "inaccessible"
        parent.mkdir()
        target = parent / "nested" / self.source.name
        if os.name == "nt":
            account = subprocess.check_output(["whoami"], text=True).strip()
            subprocess.run(["icacls", str(parent), "/deny", f"{account}:(WD,AD)"], capture_output=True, check=True)
            self.addCleanup(subprocess.run, ["icacls", str(parent), "/remove:d", account], capture_output=True, check=True)
        else:
            if os.getuid() == 0:
                self.skipTest("Root bypasses filesystem permission checks")
            parent.chmod(0o500)
            self.addCleanup(parent.chmod, 0o700)
        with self.assertRaises(PermissionError):
            operations.backup(self.source, target)
        with self.assertRaises(PermissionError):
            operations.restore(self.snapshot, target)
        self.assertFalse(target.parent.exists())
        self.assertEqual((digest(self.snapshot), digest(sidecar(self.snapshot))), expected)

    @unittest.skipUnless(os.name == "nt", "Requires native Windows sharing restrictions")
    def test_exclusively_locked_snapshot_is_neither_overwritten_nor_restored(self):
        import ctypes
        from ctypes import wintypes

        operations.backup(self.source, self.snapshot)
        expected = digest(self.snapshot), digest(sidecar(self.snapshot))
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.CreateFileW.argtypes = (wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD,
                                       ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE)
        kernel.CreateFileW.restype = wintypes.HANDLE
        kernel.CloseHandle.argtypes = (wintypes.HANDLE,)
        generic_read, open_existing = 0x80000000, 3
        handle = kernel.CreateFileW(str(self.snapshot), generic_read, 0, None, open_existing, 0, None)
        self.assertNotEqual(handle, ctypes.c_void_p(-1).value, ctypes.get_last_error())
        try:
            with self.assertRaises(FileExistsError):
                operations.backup(self.source, self.snapshot)
            with self.assertRaises(PermissionError):
                operations.restore(self.snapshot, self.restored)
            self.assertFalse(self.restored.parent.exists())
        finally:
            kernel.CloseHandle(handle)
        self.assertEqual((digest(self.snapshot), digest(sidecar(self.snapshot))), expected)
        operations.restore(self.snapshot, self.restored)
        self.assert_valid(self.restored)


if __name__ == "__main__":
    operation, source, destination, checkpoint, signal = sys.argv[1:]
    worker(operation, Path(source), Path(destination), checkpoint, Path(signal))
