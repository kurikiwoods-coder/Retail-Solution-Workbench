import unittest
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from core import discovery, fit_gap, maturity, projects, requirements
from core.database import inspect_database, migrate, transaction


class AuditDiscoveryFitGapTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.database = Path(folder.name) / "audit.sqlite3"
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            customer = projects.create_customer(connection, "Synthetic specialty retailer")
            self.project = projects.create_project(
                connection, "Synthetic stock audit", customer_id=customer["id"], store_count=20,
            )["id"]
            self.stakeholder = projects.create_stakeholder(connection, self.project, "Synthetic planner")["id"]
            self.foreign = projects.create_project(connection, "Synthetic foreign fixture")["id"]
            self.source_fields = {
                "title": "Original inventory count notes", "type": "INTERVIEW",
                "origin": "Synthetic store", "authorization": "LOCAL_ONLY",
                "content": "First line.\nShelf counts are recorded on paper.",
                "stakeholder_id": self.stakeholder,
            }
            self.source = discovery.create_source(connection, self.project, self.source_fields)
            self.evidence = discovery.create_evidence(
                connection, self.project, self.source["current_revision"]["id"], "Line 2",
                "Shelf counts are recorded on paper.",
            )
            self.requirement_fields = {
                "statement": "Record shelf counts", "category": "INVENTORY",
                "stakeholder_id": self.stakeholder, "priority": "CRITICAL",
                "acceptance_criterion": "Record each count with a timestamp",
                "in_scope": True, "evidence_ids": [self.evidence["id"]],
            }

    def test_revised_requirement_does_not_inherit_a_rejected_review(self):
        with transaction(self.database, write=True) as connection:
            requirement = requirements.create_requirement(connection, self.project, self.requirement_fields)
            identifier = requirement["id"]
            review_fields = {
                "revision": 1, "previous_review_id": None, "candidate_ids": [],
                "status": "REJECTED", "category": "UNSUPPORTED", "reviewer": "Synthetic reviewer",
                "rationale": "Scope needs clarification", "assumptions": "", "constraints": "",
                "critical_blocker": False,
            }
            rejected = fit_gap.create_review(connection, self.project, identifier, review_fields)
            before = fit_gap.matrix(connection, self.project)["rows"][0]
            self.assertEqual(before["review_state"], "REJECTED")
            revised = requirements.revise_requirement(connection, self.project, identifier, 1, {
                **self.requirement_fields, "statement": "Record shelf counts by aisle",
            })
            self.assertEqual(revised["uid"], requirement["uid"])
            after = fit_gap.matrix(connection, self.project)["rows"][0]
            self.assertEqual((after["review_state"], after["effective_category"]), ("STALE", "UNKNOWN"))
            self.assertEqual(after["review"], rejected)
            approved = fit_gap.create_review(connection, self.project, identifier, {
                **review_fields, "status": "APPROVED", "revision": 2, "previous_review_id": rejected["id"],
                "rationale": "Catalog reviewed; no count workflow is present", "critical_blocker": True,
            })
            self.assertEqual(fit_gap.list_reviews(connection, self.project, identifier, 20, 0), [approved, rejected])
            summary = fit_gap.matrix(connection, self.project)["summary"]
            self.assertEqual((summary["numerator"], summary["denominator"], summary["critical_blockers"]), (0, 1, 1))

    def test_unknown_candidate_revision_distinguishes_empty_valid_history(self):
        with transaction(self.database, write=True) as connection:
            requirement = requirements.create_requirement(connection, self.project, self.requirement_fields)
            self.assertEqual(fit_gap.list_candidates(connection, self.project, requirement["id"], 1), [])
            with self.assertRaises(projects.RecordNotFound):
                fit_gap.list_candidates(connection, self.project, requirement["id"], 2)

    def test_independent_maturity_weight_and_missingness_oracle(self):
        cases = list(product((1, 3, 5, "UNKNOWN", "N/A", None), repeat=3))
        with transaction(self.database, write=True) as connection:
            initial = maturity.require_rubric(connection, self.project, 1)
            dimensions = [{
                **item, "weight": {"INVENTORY": 3, "WAREHOUSE": 7}.get(item["id"], 100),
            } for item in initial["dimensions"]]
            anchors = {"anchor_1": "Paper", "anchor_3": "Partial", "anchor_5": "Measured"}
            questions = [
                {"id": "I-light", "dimension_id": "INVENTORY", "prompt": "Capture", "weight": 2, **anchors},
                {"id": "I-heavy", "dimension_id": "INVENTORY", "prompt": "Validate", "weight": 5, **anchors},
                {"id": "W", "dimension_id": "WAREHOUSE", "prompt": "Reconcile", "weight": 9, **anchors},
            ]
            other_questions = [question for question in initial["questions"]
                               if question["dimension_id"] not in {"INVENTORY", "WAREHOUSE"}]
            questions += other_questions
            other_answers = {question["id"]: {"value": "N/A"} for question in other_questions}
            rubric = maturity.revise_rubric(connection, self.project, 1, dimensions, questions)
            for first, second, third in cases:
                with self.subTest(values=(first, second, third)):
                    pairs = list(zip(("I-light", "I-heavy", "W"), (first, second, third), strict=True))
                    answers = {**other_answers, **{key: {"value": value} for key, value in pairs if value is not None}}
                    stats = maturity.score_assessment(rubric, answers)["overall"]
                    stock_votes = ([first] * 2 if isinstance(first, int) else []) + (
                        [second] * 5 if isinstance(second, int) else []
                    )
                    dimension_votes = ([sum(stock_votes) / len(stock_votes)] * 3 if stock_votes else []) + (
                        [third] * 7 if isinstance(third, int) else []
                    )
                    expected = sum(dimension_votes) / len(dimension_votes) if dimension_votes else None
                    if expected is None:
                        self.assertIsNone(stats["score"])
                    else:
                        self.assertAlmostEqual(stats["score"], expected, places=13)
                    applicable = 3 - (first, second, third).count("N/A")
                    answered = sum(isinstance(value, int) for value in (first, second, third))
                    self.assertEqual((stats["answered"], stats["applicable"]), (answered, applicable))
                    self.assertEqual(stats["coverage"], answered / applicable if applicable else None)
            answers = {**other_answers, "I-light": {"value": 2, "evidence_ids": [self.evidence["id"]]},
                       "I-heavy": {"value": 5}, "W": {"value": 4}}
            fields = {"name": "Audit complete", "rubric_version": 2, "answers": answers, "priorities": {}}
            assessment = maturity.create_assessment(connection, self.project, fields)
            self.assertAlmostEqual(assessment["current_revision"]["result"]["overall"]["score"], 283 / 70, places=13)
            maturity.revise_rubric(connection, self.project, 2, dimensions, [{**q, "weight": 1} for q in questions])
        with transaction(self.database) as connection:
            self.assertEqual(maturity.require_assessment(connection, self.project, assessment["id"]), assessment)
            self.assertEqual(maturity.require_rubric(connection, self.project, 2), rubric)
            self.assertEqual(discovery.require_evidence(connection, self.project, self.evidence["id"])["sha256"],
                             sha256(b"Shelf counts are recorded on paper.").hexdigest())

    def test_parallel_review_writers_and_source_reassessment(self):
        with transaction(self.database, write=True) as connection:
            requirement = requirements.create_requirement(connection, self.project, self.requirement_fields)
            cap_fields = {
                "product": "Synthetic stock", "module": "Counts", "product_version": "1",
                "statement": "Record shelf counts", "constraints": "", "validity": "ACTIVE",
                "verification_state": "VERIFIED", "source_revision_id": self.source["current_revision"]["id"],
            }
            capability = requirements.create_capability(connection, self.project, cap_fields)
            match_fields = {"revision": 1, "capability_id": capability["id"], "capability_revision": 1}
            original = fit_gap.create_candidate(connection, self.project, requirement["id"], match_fields)
            self.assertEqual(fit_gap.create_candidate(connection, self.project, requirement["id"], match_fields), original)
            summary = fit_gap.matrix(connection, self.project)["summary"]
            self.assertEqual((summary["numerator"], summary["denominator"]), (0, 1))
            fields = {
                "revision": 1, "previous_review_id": None, "candidate_ids": [original["id"]],
                "status": "APPROVED", "category": "CONFIGURATION", "rationale": "Synthetic reviewer checked both inputs",
                "assumptions": "", "constraints": "", "critical_blocker": False,
            }
        start = Barrier(2)

        def approve_as(reviewer):
            start.wait(timeout=5)
            try:
                with transaction(self.database, write=True) as connection:
                    return fit_gap.create_review(
                        connection, self.project, requirement["id"], {**fields, "reviewer": reviewer},
                    )["status"]
            except projects.RecordConflict as error:
                return error.code

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(approve_as, ("Synthetic reviewer A", "Synthetic reviewer B")))
        self.assertCountEqual(results, ["APPROVED", "stale_review"])
        with transaction(self.database, write=True) as connection:
            row = fit_gap.matrix(connection, self.project)["rows"][0]
            review = row["review"]
            self.assertEqual(row["effective_category"], "CONFIGURATION")
            with self.assertRaises(projects.RecordNotFound):
                fit_gap.list_candidates(connection, self.foreign, requirement["id"])
            revised_source = discovery.revise_source(connection, self.project, self.source["id"], 1, {
                **self.source_fields, "title": "Revised digital counts",
                "content": "First line.\nShelf counts are recorded in the store portal.",
            })
            stale = fit_gap.matrix(connection, self.project)
            self.assertEqual((stale["summary"]["numerator"], stale["rows"][0]["review_state"]), (0, "STALE"))
            self.assertEqual(stale["rows"][0]["review"]["invalidated_reason"], "SOURCE_REVISED")
            self.assertEqual(stale["rows"][0]["review"]["status"], "APPROVED")
            replacement = discovery.create_evidence(
                connection, self.project, revised_source["current_revision"]["id"], "Line 2",
                "Shelf counts are recorded in the store portal.",
            )
            requirements.revise_requirement(connection, self.project, requirement["id"], 1, {
                **self.requirement_fields, "evidence_ids": [replacement["id"]],
            })
            requirements.revise_capability(connection, self.project, capability["id"], 1, {
                **cap_fields, "source_revision_id": revised_source["current_revision"]["id"],
            })
            rematch = fit_gap.create_candidate(connection, self.project, requirement["id"], {
                **match_fields, "revision": 2, "capability_revision": 2,
            })
            updated = fit_gap.create_review(connection, self.project, requirement["id"], {
                **fields, "revision": 2, "previous_review_id": review["id"], "candidate_ids": [rematch["id"]],
                "reviewer": "Synthetic reviewer C",
            })
            summary = fit_gap.matrix(connection, self.project)["summary"]
            self.assertEqual((summary["numerator"], summary["denominator"], summary["coverage"]), (1, 1, 1))
            self.assertEqual(updated["status"], "APPROVED")
            requirements.revise_requirement(connection, self.project, requirement["id"], 2, {
                **self.requirement_fields, "in_scope": False, "evidence_ids": [replacement["id"]],
            })
            no_scope = fit_gap.matrix(connection, self.project)["summary"]
            self.assertEqual((no_scope["numerator"], no_scope["denominator"], no_scope["coverage"]), (0, 0, None))
        self.assertEqual(inspect_database(self.database)["foreign_keys"], "ok")


if __name__ == "__main__":
    unittest.main()
