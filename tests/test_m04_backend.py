import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from core import discovery, fit_gap, projects, requirements
from core.database import inspect_database, migrate, transaction


class RequirementsFitGapTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.database = Path(folder.name) / "workbench.sqlite3"
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            self.project = projects.create_project(connection, "Synthetic M04 A")["id"]
            self.other = projects.create_project(connection, "Synthetic M04 B")["id"]
            source = discovery.create_source(connection, self.project, {
                "title": "Product evidence", "type": "REPORT", "origin": "Synthetic catalog",
                "authorization": "LOCAL_ONLY", "content": "The stock service supports replenishment and barcode alerts.",
            })
            self.source_revision = source["current_revision"]
            self.evidence = discovery.create_evidence(
                connection, self.project, self.source_revision["id"], "p1", "stock service supports replenishment",
            )

    def create_requirement(self, connection, project_id=None):
        return requirements.create_requirement(connection, project_id or self.project, {
            "statement": "Replenishment barcode alerts", "category": "INVENTORY",
            "stakeholder_id": None, "priority": "HIGH", "acceptance_criterion": "Alerts are visible",
            "in_scope": True, "evidence_ids": [self.evidence["id"]],
        })

    def create_capability(self, connection):
        return requirements.create_capability(connection, self.project, {
            "product": "Retail Suite", "module": "Inventory", "product_version": "1.0",
            "statement": "Replenishment barcode alerts", "constraints": "",
            "source_revision_id": self.source_revision["id"], "validity": "ACTIVE", "verification_state": "VERIFIED",
        })

    def approve(self, connection, requirement, candidate):
        return fit_gap.create_review(connection, self.project, requirement["id"], {
            "revision": requirement["current_revision"]["revision"], "previous_review_id": None,
            "candidate_ids": [candidate["id"]], "status": "APPROVED", "category": "STANDARD",
            "reviewer": "Synthetic reviewer", "rationale": "Evidence verified", "assumptions": "",
            "constraints": "", "critical_blocker": False,
        })

    def test_requirement_capability_revisions_and_scope(self):
        with transaction(self.database, write=True) as connection:
            requirement = self.create_requirement(connection)
            capability = self.create_capability(connection)
            self.assertTrue(requirement["uid"].startswith("REQ-"))
            self.assertEqual(requirement["current_revision"]["evidence_ids"], [self.evidence["id"]])
            revised = requirements.revise_requirement(
                connection, self.project, requirement["id"], 1,
                {**requirement["current_revision"], "statement": "Audited replenishment alert workflow"},
            )
            self.assertEqual(revised["current_revision"]["revision"], 2)
            revised_capability = requirements.revise_capability(
                connection, self.project, capability["id"], 1, {
                    "product": "Retail Suite", "module": "Inventory", "product_version": "1.1",
                    "statement": "Replenishment barcode alerts with audit", "constraints": "",
                    "source_revision_id": self.source_revision["id"], "validity": "ACTIVE",
                    "verification_state": "VERIFIED",
                },
            )
            self.assertEqual(revised_capability["current_revision"]["revision"], 2)
            with self.assertRaises(projects.RecordNotFound):
                requirements.require_requirement(connection, self.other, requirement["id"])
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute(
                    "INSERT INTO requirement_evidence VALUES (?, ?, 1, ?)",
                    (self.other, requirement["id"], self.evidence["id"]),
                )
        self.assertEqual(inspect_database(self.database)["foreign_keys"], "ok")

    def test_candidates_reviews_matrix_and_invalidation(self):
        with transaction(self.database, write=True) as connection:
            requirement = self.create_requirement(connection)
            capability = self.create_capability(connection)
            candidates = fit_gap.suggest_candidates(
                connection, self.project, requirement["id"], requirement["current_revision"]["revision"],
            )
            self.assertEqual(len(candidates), 1)
            manual = fit_gap.create_candidate(connection, self.project, requirement["id"], {
                "revision": 1, "capability_id": capability["id"], "capability_revision": 1,
            })
            self.assertEqual(manual["id"], candidates[0]["id"])
            review = self.approve(connection, requirement, manual)
            matrix = fit_gap.matrix(connection, self.project)
            self.assertEqual(matrix["summary"]["numerator"], 1)
            self.assertEqual(matrix["summary"]["denominator"], 1)
            self.assertEqual(matrix["summary"]["coverage"], 1)
            self.assertEqual(matrix["rows"][0]["effective_category"], "STANDARD")
            revised_capability = requirements.revise_capability(
                connection, self.project, capability["id"], 1, {
                    "product": "Retail Suite", "module": "Inventory", "product_version": "1.1",
                    "statement": "Changed", "constraints": "", "source_revision_id": self.source_revision["id"],
                    "validity": "ACTIVE", "verification_state": "VERIFIED",
                },
            )
            stale = fit_gap.matrix(connection, self.project)
            self.assertEqual(stale["summary"]["numerator"], 0)
            self.assertEqual(stale["rows"][0]["effective_category"], "UNKNOWN")
            self.assertEqual(stale["rows"][0]["review_state"], "STALE")
            history = fit_gap.list_reviews(connection, self.project, requirement["id"], 20, 0)
            self.assertEqual(history[0]["id"], review["id"])
            self.assertEqual(history[0]["invalidated_reason"], "CAPABILITY_REVISED")
            with self.assertRaises(projects.RecordConflict):
                fit_gap.create_review(connection, self.project, requirement["id"], {
                    "revision": 1, "previous_review_id": review["id"], "candidate_ids": [manual["id"]],
                    "status": "APPROVED", "category": "STANDARD", "reviewer": "Again",
                    "rationale": "Stale", "assumptions": "", "constraints": "", "critical_blocker": False,
                })
            self.assertEqual(revised_capability["current_revision"]["revision"], 2)

    def test_approval_requires_current_evidence_and_eligible_capability(self):
        with transaction(self.database, write=True) as connection:
            requirement = self.create_requirement(connection)
            capability = self.create_capability(connection)
            candidate = fit_gap.create_candidate(connection, self.project, requirement["id"], {
                "revision": 1, "capability_id": capability["id"], "capability_revision": 1,
            })
            archived = discovery.archive_evidence(connection, self.project, self.evidence["id"])
            discovery.archive_source(connection, self.project, self.source_revision["source_id"], 1)
            with self.assertRaises(projects.RecordConflict):
                self.approve(connection, requirement, candidate)
            self.assertEqual(archived["status"], "ARCHIVED")
            with self.assertRaises(projects.RecordConflict):
                requirements.create_capability(connection, self.project, {
                    "product": "Retail Suite", "module": "Inventory", "product_version": "1.0",
                    "statement": "Unverified", "constraints": "", "source_revision_id": self.source_revision["id"],
                    "validity": "ACTIVE", "verification_state": "VERIFIED",
                })

    def test_source_revision_invalidates_linked_approval_and_requires_relinking(self):
        with transaction(self.database, write=True) as connection:
            requirement = self.create_requirement(connection)
            fields = {
                "revision": 1, "previous_review_id": None, "candidate_ids": [],
                "status": "APPROVED", "category": "UNSUPPORTED", "reviewer": "Synthetic reviewer",
                "rationale": "Capability absent", "assumptions": "", "constraints": "", "critical_blocker": True,
            }
            approved = fit_gap.create_review(connection, self.project, requirement["id"], fields)
            revised_source = discovery.revise_source(
                connection, self.project, self.source_revision["source_id"], 1,
                {**self.source_revision, "content": "Barcode alerts are handled manually."},
            )
            stale = fit_gap.matrix(connection, self.project)
            self.assertEqual(stale["rows"][0]["review_state"], "STALE")
            self.assertEqual(stale["rows"][0]["review"]["invalidated_reason"], "SOURCE_REVISED")
            self.assertEqual(stale["summary"]["critical_blockers"], 0)
            with self.assertRaisesRegex(projects.RecordConflict, "newer revision"):
                fit_gap.create_review(connection, self.project, requirement["id"], {
                    **fields, "previous_review_id": approved["id"],
                })
            replacement = discovery.create_evidence(
                connection, self.project, revised_source["current_revision"]["id"], "Paragraph 1",
                "Barcode alerts are handled manually.",
            )
            requirement = requirements.revise_requirement(
                connection, self.project, requirement["id"], 1,
                {**requirement["current_revision"], "evidence_ids": [replacement["id"]]},
            )
            fit_gap.create_review(connection, self.project, requirement["id"], {
                **fields, "revision": 2, "previous_review_id": approved["id"],
            })
            self.assertEqual(fit_gap.matrix(connection, self.project)["rows"][0]["effective_category"], "UNSUPPORTED")
            discovery.archive_evidence(connection, self.project, replacement["id"])
            row = fit_gap.matrix(connection, self.project)["rows"][0]
            self.assertEqual(row["review"]["invalidated_reason"], "EVIDENCE_ARCHIVED")
            self.assertEqual(row["effective_category"], "UNKNOWN")

    def test_six_categories_review_boundary_coverage_and_out_of_scope(self):
        category_sequence = ("STANDARD",) * 4 + ("CONFIGURATION",) * 2 + fit_gap.CATEGORIES[2:]
        with transaction(self.database, write=True) as connection:
            capability = self.create_capability(connection)
            self.assertIsNone(fit_gap.matrix(connection, self.project)["summary"]["coverage"])
            records = []
            for category in category_sequence:
                record = self.create_requirement(connection)
                category_requires_candidate = category in fit_gap.CATEGORIES[:4]
                selected = [fit_gap.create_candidate(connection, self.project, record["id"], {
                    "revision": 1, "capability_id": capability["id"], "capability_revision": 1,
                })["id"]] if category_requires_candidate else []
                draft = fit_gap.matrix(connection, self.project)["rows"][-1]
                self.assertEqual((draft["review_state"], draft["effective_category"]), ("DRAFT", "UNKNOWN"))
                review_fields = {
                    "revision": 1, "previous_review_id": None, "candidate_ids": selected,
                    "status": "APPROVED", "category": category, "reviewer": "Synthetic reviewer",
                    "rationale": "Reviewed synthetic evidence", "assumptions": "", "constraints": "",
                    "critical_blocker": category == "UNSUPPORTED",
                }
                review = fit_gap.create_review(connection, self.project, record["id"], review_fields)
                records.append((record, review))
            out_of_scope = self.create_requirement(connection)
            requirements.revise_requirement(connection, self.project, out_of_scope["id"], 1, {
                **out_of_scope["current_revision"], "in_scope": False,
            })
            summary = fit_gap.matrix(connection, self.project)["summary"]
            self.assertEqual((summary["numerator"], summary["denominator"], summary["coverage"]), (6, 10, 0.6))
            self.assertEqual(summary["category_counts"], {
                "STANDARD": 4, "CONFIGURATION": 2, "INTEGRATION": 1, "CUSTOMIZATION": 1,
                "UNSUPPORTED": 1, "UNKNOWN": 1,
            })
            record, review = records[0]
            rejection = {
                "revision": 1, "previous_review_id": review["id"], "candidate_ids": review["candidate_ids"],
                "status": "REJECTED", "category": "STANDARD", "reviewer": "Second reviewer",
                "rationale": "Synthetic catalog coverage insufficient", "assumptions": "", "constraints": "",
                "critical_blocker": False,
            }
            with self.assertRaisesRegex(projects.RecordConflict, "review changed"):
                fit_gap.create_review(connection, self.project, record["id"], {**rejection, "previous_review_id": None})
            fit_gap.create_review(connection, self.project, record["id"], rejection)
            matrix = fit_gap.matrix(connection, self.project)
            self.assertEqual(matrix["summary"]["coverage"], 0.5)
            self.assertEqual(matrix["summary"]["denominator"], 10)
            self.assertEqual(matrix["rows"][0]["review_state"], "REJECTED")
            self.assertEqual(matrix["rows"][0]["effective_category"], "UNKNOWN")


if __name__ == "__main__":
    unittest.main()
