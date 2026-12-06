from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest
from uuid import uuid4

from core.database import migrate, transaction
from core.projects import RecordConflict, create_project, edit_project, list_projects


class ProjectCreationIdentityTests(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.database = Path(scratch.name) / "workbench.sqlite3"
        migrate(self.database)

    def test_concurrent_replay_inserts_once_and_normal_creates_remain_distinct(self):
        creation_id = str(uuid4())
        ready = Barrier(2, timeout=5)
        name = "Synthetic receiving pilot"

        def create():
            ready.wait()
            with transaction(self.database, write=True) as connection:
                return dict(create_project(connection, name, creation_id=creation_id))

        with ThreadPoolExecutor(max_workers=2) as pool:
            first, replay = pool.submit(create), pool.submit(create)
            project = first.result(timeout=10)
            self.assertEqual(project, replay.result(timeout=10))
        self.assertEqual(creation_id, project["id"])
        with transaction(self.database, write=True) as connection:
            self.assertEqual([project], [dict(row) for row in list_projects(connection, 10, 0)])
            another = create_project(connection, name)
            self.assertNotEqual(creation_id, another["id"])
            self.assertEqual(2, len(list_projects(connection, 10, 0)))

    def test_reusing_identifier_after_payload_or_revision_change_preserves_row(self):
        creation_id = str(uuid4())
        with transaction(self.database, write=True) as connection:
            project = create_project(connection, "Synthetic pilot", scope="Receiving", creation_id=creation_id)
        with self.assertRaises(RecordConflict) as conflict, transaction(self.database, write=True) as connection:
            create_project(connection, "Synthetic pilot", scope="Returns", creation_id=creation_id)
        self.assertEqual("project_create_conflict", conflict.exception.code)
        with transaction(self.database, write=True) as connection:
            changed = edit_project(connection, creation_id, project["revision"], {"scope": "Replenishment"})
        with self.assertRaises(RecordConflict), transaction(self.database, write=True) as connection:
            create_project(connection, "Synthetic pilot", scope="Receiving", creation_id=creation_id)
        with transaction(self.database) as connection:
            self.assertEqual([dict(changed)], [dict(row) for row in list_projects(connection, 10, 0)])
