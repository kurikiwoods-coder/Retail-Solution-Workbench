import json
import sqlite3
import unittest
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

from pydantic import ValidationError

from apps.api.discovery import Answer, RubricInput
from core import discovery, maturity, projects, report_formats
from core.database import inspect_database, migrate, transaction
from gate1_load_recovery import request, server


class DiscoveryMaturityTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.database = Path(folder.name) / "workbench.sqlite3"
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            self.project = projects.create_project(connection, "Synthetic convenience chain")["id"]
            self.other = projects.create_project(connection, "Synthetic specialty chain")["id"]

    def interview(self, connection, project_id=None):
        fields = {
            "title": "Replenishment discovery", "type": "INTERVIEW", "origin": "Synthetic store visit",
            "authorization": "LOCAL_ONLY", "content": "Store teams reconcile stock manually.\nSecond paragraph.",
        }
        return discovery.create_source(connection, project_id or self.project, fields), fields

    def five_questions(self, connection):
        default = maturity.require_rubric(connection, self.project, 1)
        questions = [
            {**default["questions"][0], "id": f"Q-{number}"}
            for number in range(1, 6)
        ]
        return maturity.revise_rubric(connection, self.project, 1, default["dimensions"], questions + default["questions"][1:])

    def test_source_revision_digest_and_excerpt_survive_revisions_and_archival(self):
        with transaction(self.database, write=True) as connection:
            source, fields = self.interview(connection)
            source_id = source["id"]
            initial = source["current_revision"]
            self.assertEqual(initial["sha256"], sha256(fields["content"].encode()).hexdigest())
            self.assertEqual(initial["authorization"], "LOCAL_ONLY")
            excerpt = "Store teams reconcile stock manually."
            evidence = discovery.create_evidence(connection, self.project, initial["id"], "Paragraph 1", excerpt)
            self.assertEqual(evidence["sha256"], sha256(excerpt.encode()).hexdigest())
            with self.assertRaises(discovery.InvalidExcerpt):
                discovery.create_evidence(connection, self.project, initial["id"], "Paragraph 1", "Unsupported")
            changed = {**fields, "content": "Stores use a portal.", "authorization": "UNREVIEWED"}
            revised = discovery.revise_source(connection, self.project, source_id, 1, changed)
            self.assertNotEqual(revised["current_revision"]["sha256"], initial["sha256"])
            self.assertEqual(revised["current_revision"]["revision"], 2)
            with self.assertRaises(projects.RecordConflict):
                discovery.revise_source(connection, self.project, source_id, 1, changed)
            archived_source = discovery.archive_source(connection, self.project, source_id, 2)
            self.assertEqual(archived_source["status"], "ARCHIVED")
            self.assertEqual(discovery.list_sources(connection, self.project, 20, 0), [])
            self.assertEqual(discovery.list_evidence(connection, self.project, 20, 0), [])
            with self.assertRaises(projects.RecordConflict):
                discovery.require_evidence(connection, self.project, evidence["id"], active=True)
            archived_evidence = discovery.archive_evidence(connection, self.project, evidence["id"])
            self.assertEqual(archived_evidence["status"], "ARCHIVED")
        with transaction(self.database) as connection:
            self.assertEqual(discovery.require_source_revision(connection, self.project, source_id, 1), initial)
            self.assertEqual(discovery.list_source_revisions(connection, self.project, source_id, 20, 0),
                             [revised["current_revision"], initial])
            self.assertEqual(discovery.require_evidence(connection, self.project, evidence["id"]), archived_evidence)
            self.assertEqual(discovery.list_evidence(connection, self.project, 20, 0, True), [archived_evidence])
        self.assertEqual(inspect_database(self.database)["foreign_keys"], "ok")

    def test_project_scope_rejects_foreign_sources_stakeholders_evidence_and_assessments(self):
        with transaction(self.database, write=True) as connection:
            stakeholder = projects.create_stakeholder(connection, self.other, "Synthetic store lead")
            source, fields = self.interview(connection)
            evidence = discovery.create_evidence(connection, self.project, source["current_revision"]["id"],
                                                 "Paragraph 1", "reconcile stock manually")
            assessment_fields = {
                "name": "Baseline", "rubric_version": 1, "priorities": {},
                "answers": {"PROCUREMENT-1": {"value": 1, "evidence_ids": [evidence["id"]]}},
            }
            assessment = maturity.create_assessment(connection, self.project, assessment_fields)
        with self.assertRaises(projects.RecordNotFound), transaction(self.database, write=True) as connection:
            discovery.create_source(connection, self.project, {**fields, "stakeholder_id": stakeholder["id"]})
        with self.assertRaises(projects.RecordNotFound), transaction(self.database, write=True) as connection:
            discovery.create_evidence(connection, self.other, source["current_revision"]["id"], "Page 1", "Store teams")
        with self.assertRaises(projects.RecordNotFound), transaction(self.database, write=True) as connection:
            maturity.create_assessment(connection, self.other, assessment_fields)
        with transaction(self.database, write=True) as connection:
            self.assertEqual(len(discovery.list_sources(connection, self.project, 20, 0)), 1)
            self.assertEqual(discovery.list_sources(connection, self.other, 20, 0), [])
            self.assertEqual(maturity.list_assessments(connection, self.other, 20, 0), [])
            with self.assertRaises(projects.RecordNotFound):
                discovery.require_source_revision(connection, self.other, source["id"], 1)
            with self.assertRaises(projects.RecordNotFound):
                discovery.require_evidence(connection, self.other, evidence["id"])
            with self.assertRaises(projects.RecordNotFound):
                maturity.require_assessment(connection, self.other, assessment["id"])
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute(
                    """
                    INSERT INTO evidence_snippets
                    SELECT ?, 'foreign-source', source_revision_id, locator, excerpt, sha256, status, created_at
                    FROM evidence_snippets WHERE project_id = ? AND id = ?
                    """,
                    (self.other, self.project, evidence["id"]),
                )
            other_assessment = maturity.create_assessment(
                connection, self.other, {**assessment_fields, "answers": {}},
            )
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute(
                    "INSERT INTO assessment_evidence VALUES (?, ?, 1, 'PROCUREMENT-1', ?)",
                    (self.other, other_assessment["id"], evidence["id"]),
                )
        self.assertEqual(inspect_database(self.database)["foreign_keys"], "ok")

    def test_golden_missingness_and_immutable_rubric_and_assessment_history(self):
        with transaction(self.database, write=True) as connection:
            rubric = self.five_questions(connection)
            values = (1, 3, 5, "UNKNOWN", "N/A", *["N/A"] * 7)
            answers = {
                question["id"]: {"value": value} for question, value in zip(rubric["questions"], values, strict=True)
            }
            priorities = {"PROCUREMENT": {"impact": "HIGH", "feasibility": "LOW", "rationale": "Store labor"}}
            fields = {"name": "Discovery baseline", "rubric_version": 2, "answers": answers, "priorities": priorities}
            assessment = maturity.create_assessment(connection, self.project, fields)
            first = assessment["current_revision"]
            self.assertEqual(first["result"]["overall"], {
                "score": 3, "answered": 3, "applicable": 4, "unknown": 1, "not_applicable": 8, "coverage": 0.75,
            })
            self.assertEqual(first["priorities"], priorities)
            missing = maturity.score_assessment(rubric, {})["overall"]
            self.assertEqual(missing, {
                "score": None, "answered": 0, "applicable": 12, "unknown": 12, "not_applicable": 0, "coverage": 0,
            })
            excluded = maturity.score_assessment(rubric, {
                question["id"]: {"value": "N/A"} for question in rubric["questions"]
            })["overall"]
            self.assertEqual(excluded, {
                "score": None, "answered": 0, "applicable": 0, "unknown": 0, "not_applicable": 12, "coverage": None,
            })
            questions = [{**rubric["questions"][0], "weight": 3}, *rubric["questions"][1:]]
            latest = maturity.revise_rubric(connection, self.project, 2, rubric["dimensions"], questions)
            self.assertEqual(latest["version"], 3)
            with self.assertRaises(projects.RecordConflict):
                maturity.revise_rubric(connection, self.project, 2, rubric["dimensions"], questions)
            revised = maturity.revise_assessment(
                connection, self.project, assessment["id"], 1, {**fields, "rubric_version": 3},
            )["current_revision"]
            self.assertEqual(revised["result"]["overall"]["score"], 2.2)
            self.assertEqual(revised["result"]["overall"]["coverage"], 0.75)
        with transaction(self.database) as connection:
            self.assertEqual(maturity.require_rubric(connection, self.project, 2), rubric)
            self.assertEqual(maturity.require_rubric(connection, self.other, 1)["version"], 1)
            self.assertEqual(maturity.list_assessment_revisions(connection, self.project, assessment["id"], 20, 0),
                             [revised, first])

    def test_default_question_localization_preserves_stored_history_and_scores(self):
        fields = {
            "name": "双语历史评估 Bilingual assessment", "rubric_version": 1,
            "priorities": {}, "answers": {"PROCUREMENT-1": {"value": 1}, "INVENTORY-1": {"value": 5}},
        }
        with transaction(self.database, write=True) as connection:
            original = maturity.require_rubric(connection, self.project, 1)
            assessment = maturity.create_assessment(connection, self.project, fields)
            customized = [{**original["questions"][0], "prompt": "门店自定义问题", "anchor_3": "Custom anchor"},
                          *original["questions"][1:]]
            maturity.revise_rubric(connection, self.project, 1, original["dimensions"], customized)

        database_before = sha256(self.database.read_bytes()).hexdigest()
        with transaction(self.database) as connection:
            stored = maturity.require_rubric(connection, self.project, 1)
            self.assertEqual(stored, original)
            localized = [maturity.localized_question(question, "zh-CN") for question in stored["questions"]]
            self.assertEqual([question["id"] for question in localized], [
                "PROCUREMENT-1", "INVENTORY-1", "WAREHOUSE-1", "STORE_OPERATIONS-1",
                "CRM-1", "FINANCE-1", "DATA_BI-1", "INTEGRATION-1",
            ])
            self.assertEqual([question["weight"] for question in localized], [1] * 8)
            for source, display in zip(stored["questions"], localized, strict=True):
                self.assertEqual(maturity.localized_question(source, "en-US"), source)
                for field in ("prompt", "anchor_1", "anchor_3", "anchor_5"):
                    self.assertNotEqual(source[field], display[field])
                    self.assertRegex(display[field], r"[\u3400-\u9fff]")
            custom = maturity.require_rubric(connection, self.project, 2)["questions"][0]
            custom_display = maturity.localized_question(custom, "zh-CN")
            self.assertEqual(custom_display["prompt"], "门店自定义问题")
            self.assertEqual(custom_display["anchor_3"], "Custom anchor")
            self.assertEqual(custom_display["anchor_1"], localized[0]["anchor_1"])
            renamed = {**stored["questions"][0], "id": "USER-QUESTION"}
            self.assertEqual(maturity.localized_question(renamed, "zh-CN"), renamed)
            self.assertEqual(maturity.score_assessment({**stored, "questions": localized}, fields["answers"]),
                             maturity.score_assessment(stored, fields["answers"]))
            self.assertEqual(maturity.require_assessment(connection, self.project, assessment["id"]), assessment)
        self.assertEqual(sha256(self.database.read_bytes()).hexdigest(), database_before)

    def test_dimension_weights_ignore_unscored_dimensions_and_keep_unweighted_coverage(self):
        with transaction(self.database) as connection:
            rubric = maturity.require_rubric(connection, self.project, 1)
        rubric["dimensions"][0]["weight"] = 1
        rubric["dimensions"][1]["weight"] = 3
        rubric["dimensions"][2]["weight"] = 100
        result = maturity.score_assessment(rubric, {
            "PROCUREMENT-1": {"value": 1}, "INVENTORY-1": {"value": 5},
        })
        self.assertEqual(result["overall"]["score"], 4)
        self.assertEqual(result["overall"]["coverage"], 0.25)
        self.assertIsNone(result["dimensions"]["WAREHOUSE"]["score"])

    def test_invalid_ratings_rubric_and_unrecognized_questions_are_rejected(self):
        for value in (False, 1.0, "1", 0, 6, "unknown"):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                Answer.model_validate({"value": value})
        with transaction(self.database) as connection:
            default = maturity.require_rubric(connection, self.project, 1)
        rubric = {key: default[key] for key in ("version", "dimensions", "questions")}
        RubricInput.model_validate(rubric)
        with self.assertRaises(ValidationError):
            RubricInput.model_validate({**rubric, "questions": rubric["questions"] * 2})
        with self.assertRaises(maturity.InvalidAssessment), transaction(self.database, write=True) as connection:
            maturity.create_assessment(connection, self.project, {
                "name": "Unknown question", "rubric_version": 1, "priorities": {},
                "answers": {"other-question": {"value": 3}},
            })
        with transaction(self.database) as connection:
            self.assertEqual(maturity.list_assessments(connection, self.project, 20, 0), [])

    def test_api_rejects_incomplete_new_rubrics_and_labels_legacy_assessments(self):
        route = f"/projects/{self.project}"
        with server(self.database.parent) as port:
            rubric = request(port, "GET", f"{route}/rubric/versions/1")
            questions = rubric["questions"]
            payload = {key: rubric[key] for key in ("version", "dimensions", "questions")}
            self.assertEqual(rubric["missing_dimensions"], [])
            for invalid in (questions[:1], questions[:-1], questions + questions[:1],
                            [{**questions[0], "dimension_id": "INVALID"}, *questions[1:]]):
                with self.subTest(questions=len(invalid)):
                    request(port, "POST", f"{route}/rubric/versions", data={**payload, "questions": invalid}, expected=422)
            request(port, "POST", f"{route}/rubric/versions", data=payload, expected=201)
            with transaction(self.database, write=True) as connection:
                connection.execute(
                    "INSERT INTO rubric_versions (project_id, version, dimensions_json, questions_json, created_at) VALUES (?, 3, ?, ?, ?)",
                    (self.project, json.dumps(rubric["dimensions"]), json.dumps(questions[:1]), projects.now()),
                )
                fields = {"name": "Historical sparse assessment", "rubric_version": 3,
                          "priorities": {}, "answers": {questions[0]["id"]: {"value": 5, "evidence_ids": []}}}
                saved = maturity.create_assessment(connection, self.project, fields)
            stored = saved["current_revision"]
            missing = list(maturity.DIMENSION_PROMPTS)[1:]
            self.assertEqual(stored["result"]["overall"]["coverage"], 1)
            sparse_rubric = request(port, "GET", f"{route}/rubric/versions/3")
            self.assertEqual(sparse_rubric["missing_dimensions"], missing)
            self.assertEqual(request(port, "GET", f"{route}/rubric/versions")[0]["missing_dimensions"], missing)
            assessment_route = f"{route}/assessments/{saved['id']}"
            displayed = request(port, "GET", assessment_route)["current_revision"]
            self.assertEqual(displayed, request(port, "GET", f"{assessment_route}/revisions")[0])
            self.assertEqual(displayed, request(port, "GET", f"{route}/assessments")[0]["current_revision"])
            self.assertEqual(displayed["missing_dimensions"], missing)
            self.assertEqual(displayed["result"]["overall"]["score"], 5)
            self.assertIsNone(displayed["result"]["overall"]["coverage"])
            created = request(port, "POST", f"{route}/assessments", data={**fields, "name": "New on legacy rubric"}, expected=201)
            self.assertIsNone(created["current_revision"]["result"]["overall"]["coverage"])
            rows = dict(report_formats._maturity_rows(stored, sparse_rubric))
            self.assertIn("INCOMPLETE", rows["Overall"])
            self.assertNotIn("100%", rows["Overall"])
            self.assertEqual(rows["INVENTORY"], "No questions configured")
            with transaction(self.database) as connection:
                self.assertEqual(maturity.require_assessment(connection, self.project, saved["id"]), saved)


if __name__ == "__main__":
    unittest.main()
