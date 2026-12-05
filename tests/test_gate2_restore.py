from datetime import datetime, timedelta, timezone
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path, PurePosixPath
import stat
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from zipfile import BadZipFile, ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

from scripts import gate2_package
from scripts.gate2_package import staged_restore
from scripts.gate2_zip import ZipLimits, _plan_members, compare_source, safe_name, standard_path, unpack, windows_io_path


ARCHIVE_TIME = datetime(2026, 12, 4, 15, 25, 26, tzinfo=timezone.utc)
FILES = {
    "bin/run.sh": (b"#!/bin/sh\necho Gate 2 restoration test\n", 0o755),
    "notes.txt": (b"Gate 2 restoration test fixture.\n" * 8, 0o644),
}


def write_source(path, members=FILES, zone=timezone.utc, alternate=False, compression_level=None):
    local_time = ARCHIVE_TIME.astimezone(zone).timetuple()[:6]
    compression = ZIP_DEFLATED if alternate else ZIP_STORED
    names = sorted(members, reverse=alternate)
    with ZipFile(path, "x") as archive:
        if any(name.startswith("bin/") for name in members):
            archive.mkdir("bin/")
        if alternate:
            archive.comment = b"Alternate ZIP container metadata"
        for name in names:
            content, permissions = members[name]
            entry = ZipInfo(name, local_time)
            entry.create_system = 3
            if alternate:
                entry.comment = b"Member comment"
                entry.extra = b"\xfe\xca\x01\x00x"
                permissions &= ~0o111
            entry.external_attr = (stat.S_IFREG | permissions) << 16
            archive.writestr(entry, content, compress_type=compression, compresslevel=compression_level)


def member_descriptor(name, file_type=stat.S_IFREG):
    member = ZipInfo(name)
    member.create_system = 3
    member.external_attr = (file_type | 0o644) << 16
    return member


class ZipRestoreTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.accepted = self.root / "source.zip"
        write_source(self.accepted)

    def test_timezones_and_container_metadata_preserve_source_equivalence(self):
        compressed_archive = None
        for city, offset in (("Shanghai", 8), ("Tokyo", 9)):
            with self.subTest(city=city):
                regenerated = self.root / f"{city}.zip"
                compression_level = 1 if city == "Shanghai" else 9
                write_source(regenerated, zone=timezone(timedelta(hours=offset), city), alternate=True,
                             compression_level=compression_level)
                with ZipFile(self.accepted) as accepted_zip, ZipFile(regenerated) as regenerated_zip:
                    self.assertNotEqual(accepted_zip.getinfo("notes.txt").date_time,
                                        regenerated_zip.getinfo("notes.txt").date_time)
                self.assertNotEqual(self.accepted.read_bytes(), regenerated.read_bytes())
                self.assertEqual(compare_source(self.accepted, regenerated), len(FILES))
                if compressed_archive is not None:
                    self.assertEqual(compare_source(compressed_archive, regenerated), len(FILES))
                compressed_archive = regenerated

    def test_source_comparison_rejects_modified_missing_and_extra_files(self):
        original, mode = FILES["notes.txt"]
        cases = {
            "modified": {**FILES, "notes.txt": (b"X" + original[1:], mode)},
            "missing": {"bin/run.sh": FILES["bin/run.sh"]},
            "extra": {**FILES, "readme.txt": (b"Additional fixture\n", 0o644)},
        }
        for name, entries in cases.items():
            with self.subTest(name=name):
                regenerated = self.root / f"{name}.zip"
                write_source(regenerated, entries)
                with self.assertRaises(ValueError):
                    compare_source(self.accepted, regenerated)

    def test_unpack_preserves_ordinary_file_bytes(self):
        destination = self.root / "restored"
        unpack(self.accepted, destination)
        found = {file.relative_to(destination).as_posix(): file.read_bytes()
                 for file in destination.rglob("*") if file.is_file()}
        self.assertEqual(found, {name: content for name, (content, _) in FILES.items()})

    def test_unpack_rejects_ordinary_zip_when_each_limit_is_exceeded(self):
        compressed = self.root / "compressed.zip"
        write_source(compressed, alternate=True)
        largest_file = max(len(content) for content, _ in FILES.values())
        cases = {
            "archive_bytes": ZipLimits(max_archive_bytes=self.accepted.stat().st_size - 1),
            "entries": ZipLimits(max_entries=1),
            "file_bytes": ZipLimits(max_file_bytes=largest_file - 1),
            "total_bytes": ZipLimits(max_total_bytes=largest_file),
            "ratio": ZipLimits(max_ratio=1),
        }
        for name, limits in cases.items():
            with self.subTest(limit=name):
                archive = compressed if name == "ratio" else self.accepted
                destination = self.root / name
                before = set(self.root.iterdir())
                with self.assertRaises(ValueError):
                    unpack(archive, destination, limits=limits)
                self.assertEqual(set(self.root.iterdir()), before)

    def test_noncanonical_and_reserved_names_are_rejected_by_validator(self):
        self.assertEqual(safe_name("folder/files/report.txt"), PurePosixPath("folder/files/report.txt"))
        for name in ("", "/report.txt", "folder/../report.txt", "C:/report.txt", "//host/share/report.txt",
                     "folder//report.txt", "folder/./report.txt", "folder/report.txt ", "folder/CON.txt"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                safe_name(name)

    def test_member_validator_accepts_explicit_directory_with_matching_descendant(self):
        directory = member_descriptor("docs/", stat.S_IFDIR)
        report = member_descriptor("docs/report.txt")
        for members in ([directory, report], [report, directory]):
            with self.subTest(first=members[0].filename):
                planned, _ = _plan_members(members, ZipLimits())
                self.assertIs(planned[PurePosixPath("docs/report.txt")], report)

    def test_member_validator_rejects_collisions_and_links_without_writing_archives(self):
        cases = {
            "duplicate": [member_descriptor("notes.txt"), member_descriptor("notes.txt")],
            "case collision": [member_descriptor("docs/report.txt"), member_descriptor("Docs/report.txt")],
            "ancestor case collision": [member_descriptor("docs/report.txt"), member_descriptor("Docs/notes.txt")],
            "ancestor is a file": [member_descriptor("docs"), member_descriptor("docs/report.txt")],
            "symbolic link": [member_descriptor("notes.txt", stat.S_IFLNK)],
        }
        for reason, members in cases.items():
            with self.subTest(reason=reason), self.assertRaises(ValueError):
                _plan_members(members, ZipLimits())

    def test_unpack_leaves_existing_destination_and_contents_intact(self):
        destination = self.root / "existing"
        destination.mkdir()
        saved = destination / "saved.txt"
        saved.write_bytes(b"User file")
        with self.assertRaises((FileExistsError, ValueError)):
            unpack(self.accepted, destination)
        self.assertEqual(list(destination.iterdir()), [saved])
        self.assertEqual(saved.read_bytes(), b"User file")

    def test_unpack_rejects_crc_corruption_in_ordinary_stored_data(self):
        corrupted = self.root / "corrupted.zip"
        payload, _ = FILES["notes.txt"]
        data = self.accepted.read_bytes()
        self.assertEqual(data.count(payload), 1)
        corrupted.write_bytes(data.replace(payload, b"X" + payload[1:]))
        destination = self.root / "restored"
        before = set(self.root.iterdir())
        with self.assertRaisesRegex(BadZipFile, "CRC"):
            unpack(corrupted, destination)
        self.assertEqual(set(self.root.iterdir()), before)
        self.assertTrue(corrupted.is_file())

    def test_unpack_limits_bytes_delivered_by_zip_reader(self):
        destination = self.root / "restored"
        original_open = ZipFile.open

        def open_member(archive, name, *args, **kwargs):
            if getattr(name, "filename", name) == "notes.txt":
                return BytesIO(FILES["notes.txt"][0] + b"Extra")
            return original_open(archive, name, *args, **kwargs)

        with patch.object(ZipFile, "open", autospec=True, side_effect=open_member):
            with self.assertRaisesRegex(ValueError, "expanded beyond declared size"):
                unpack(self.accepted, destination)
        self.assertFalse(destination.exists())

    def test_unpack_cleans_owned_destination_after_read_failure_or_interrupt(self):
        original_open = ZipFile.open
        for failure in (BadZipFile("Injected CRC error"), OSError("Injected read error"), KeyboardInterrupt()):
            with self.subTest(failure=type(failure).__name__):
                destination = self.root / "interrupted"
                before = set(self.root.iterdir())

                def open_member(archive, name, *args, **kwargs):
                    if getattr(name, "filename", name) == "notes.txt":
                        raise failure
                    return original_open(archive, name, *args, **kwargs)

                expected = KeyboardInterrupt if isinstance(failure, KeyboardInterrupt) else (ValueError, type(failure))
                with patch.object(ZipFile, "open", autospec=True, side_effect=open_member) as open_mock:
                    with self.assertRaises(expected):
                        unpack(self.accepted, destination)
                    self.assertTrue(any(getattr(call.args[1], "filename", call.args[1]) == "notes.txt"
                                        for call in open_mock.call_args_list))
                self.assertEqual(set(self.root.iterdir()), before)


class StagedRestoreTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.target = self.root / "restored"

    def test_publishes_only_after_success(self):
        with staged_restore(self.target) as staging:
            self.assertTrue(staging.is_relative_to(self.root.resolve()))
            self.assertFalse(self.target.exists())
            (staging / "restored.txt").write_bytes(b"Verified output")
        self.assertEqual((self.target / "restored.txt").read_bytes(), b"Verified output")
        self.assertEqual(list(self.root.iterdir()), [self.target])

    def test_removes_staging_after_failure_or_interrupt(self):
        for failure in (ValueError("Injected verification failure"), KeyboardInterrupt()):
            with self.subTest(failure=type(failure).__name__):
                with self.assertRaises(type(failure)):
                    with staged_restore(self.target) as staging:
                        (staging / "partial.txt").write_bytes(b"Partial staged output")
                        raise failure
                self.assertEqual(list(self.root.iterdir()), [])

    def test_preserves_destination_created_before_or_during_staging(self):
        for created_early in (True, False):
            with self.subTest(created_early=created_early):
                target = self.root / ("early" if created_early else "during")
                protected = target / "keep.txt"
                expected = set(self.root.iterdir()) | {target}
                if created_early:
                    target.mkdir()
                    protected.write_bytes(b"User file")

                with self.assertRaises((OSError, ValueError)):
                    with staged_restore(target) as staging:
                        self.assertFalse(created_early, "An existing destination must be rejected before staging")
                        (staging / "partial.txt").write_bytes(b"Staged output")
                        target.mkdir()
                        protected.write_bytes(b"User file")
                self.assertEqual(list(target.iterdir()), [protected])
                self.assertEqual(protected.read_bytes(), b"User file")
                self.assertEqual(set(self.root.iterdir()), expected)

    def test_publication_preserves_empty_destination_created_during_staging(self):
        with self.assertRaises(FileExistsError):
            with staged_restore(self.target) as staging:
                (staging / "partial.txt").write_bytes(b"Staged output")
                self.target.mkdir()
        self.assertEqual(list(self.target.iterdir()), [])
        self.assertEqual(list(self.root.iterdir()), [self.target])


if os.getenv("RETAIL_GATE2_TEST_ARCHIVE"):
    class Gate2DeliveredArchiveTests(unittest.TestCase):
        def setUp(self):
            self.archive = Path(os.environ["RETAIL_GATE2_TEST_ARCHIVE"]).resolve()
            temp_base = windows_io_path(Path(tempfile.gettempdir()))
            self.root = standard_path(Path(self.enterContext(tempfile.TemporaryDirectory(dir=temp_base))))
            self.target = self.root / "restored"

        def run_restore(self, *arguments):
            return subprocess.run(
                [sys.executable, "-B", "-m", "scripts.gate2_package", "restore",
                 "--archive", str(self.archive), "--target", str(self.target), *arguments],
                cwd=Path(__file__).resolve().parents[1], env={**os.environ, "TZ": "Asia/Tokyo"},
                capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120,
            )

        def test_restores_delivered_archive_in_tokyo_timezone(self):
            completed = self.run_restore()
            self.assertEqual(completed.returncode, 0, completed.stdout + completed.stderr)
            report = json.loads((self.target / "archive-verification.json").read_text(encoding="utf-8"))
            self.assertEqual(report["status"], "PASS")
            self.assertEqual(report["git_fsck"], "PASS")
            with (self.target / "archive" / "source.zip").open("rb") as source:
                actual = hashlib.file_digest(source, "sha256").hexdigest()
            self.assertEqual(report["source_archive_sha256"], actual)

        def test_expected_hash_mismatch_rejects_untouched_delivered_archive(self):
            with self.archive.open("rb") as source:
                actual = hashlib.file_digest(source, "sha256").hexdigest()
            alternate_digit = "1" if actual[0] == "0" else "0"
            completed = self.run_restore("--expected-sha256", alternate_digit + actual[1:])
            self.assertNotEqual(completed.returncode, 0)
            self.assertIn("Candidate ZIP differs from expected SHA-256", completed.stderr)
            self.assertEqual(list(self.root.iterdir()), [])

        def test_delivered_archive_preserves_existing_target(self):
            self.target.mkdir()
            retained = self.target / "retained.txt"
            retained.write_text("Retain the receiving directory.", encoding="utf-8")
            completed = self.run_restore()
            self.assertEqual(completed.returncode, 1, completed.stdout + completed.stderr)
            self.assertIn("Restore target already exists", completed.stderr)
            self.assertEqual(retained.read_text(encoding="utf-8"), "Retain the receiving directory.")
            self.assertEqual(list(self.root.iterdir()), [self.target])

        @unittest.skipUnless(os.name == "nt", "requires native Windows paths")
        def test_delivered_archive_restores_deep_windows_target(self):
            parent = self.root / ("d" * max(1, 140 - len(str(self.root))))
            parent.mkdir()
            self.target = parent / "received"
            completed = self.run_restore()
            restored = windows_io_path(self.target)
            self.assertEqual(completed.returncode, 0, completed.stdout + completed.stderr)
            longest = max((path for path in restored.rglob("*") if path.is_file()), key=lambda path: len(str(path)))
            self.assertGreaterEqual(len(str(standard_path(longest))), 260)
            self.assertGreater(longest.stat().st_size, 0)
            self.assertEqual(list(parent.iterdir()), [self.target])

        @unittest.skipUnless(os.name == "nt", "requires native Windows paths")
        def test_delivered_archive_rejects_unsupported_windows_git_destination(self):
            parent = self.root / ("d" * max(1, 245 - len(str(self.root))))
            parent.mkdir()
            self.target = parent / "received"
            completed = self.run_restore()
            self.assertEqual(completed.returncode, 1, completed.stdout + completed.stderr)
            self.assertIn("Windows Git checkout path requires", completed.stderr)
            self.assertIn("Choose a shorter restore target", completed.stderr)
            self.assertEqual(list(parent.iterdir()), [])

        def test_delivered_archive_rolls_back_on_interrupt_or_failed_publication(self):
            options = SimpleNamespace(archive=self.archive, target=self.target)
            cases = {"archive_source": KeyboardInterrupt(), "publish_directory": PermissionError("Injected denial")}
            for function, failure in cases.items():
                with self.subTest(function=function):
                    with patch.object(gate2_package, function, side_effect=failure) as operation:
                        with self.assertRaises(type(failure)):
                            gate2_package.restore(options)
                    operation.assert_called_once()
                    self.assertEqual(list(self.root.iterdir()), [])
