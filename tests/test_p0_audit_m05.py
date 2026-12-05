import csv
import hashlib
import io
import unittest
from codecs import BOM_UTF8
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from core import discovery, maturity, projects, reports, requirements, scenarios
from core.backup import backup, restore
from core.database import migrate, transaction
from gate1_load_recovery import request, server


def scenario_fields(**changes):
    variant = {"initial_cost": "0", "recurring_costs": [], "recurring_benefits": []}
    return {
        "name": "Synthetic M05 audit value", "currency": "USD", "horizon_years": 2,
        "variants": {name: variant for name in ("LOW", "BASE", "HIGH")}, **changes,
    }


def line(identifier, amounts, currency="USD"):
    return {"id": identifier, "label": identifier, "currency": currency, "amounts": amounts}


class M05Audit(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.database = Path(folder.name) / "workbench.sqlite3"
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            customer = projects.create_customer(connection, "Synthetic audit customer")
            self.project = projects.create_project(connection, "合成稽核项目", customer_id=customer["id"])["id"]
            self.stakeholder = projects.create_stakeholder(connection, self.project, "Synthetic operations lead")["id"]

    def test_zero_initial_uneven_positive_flows_break_even_immediately(self):
        for costs, benefits in [(["0", "0", "0"], ["0", "1", "2"]), (["0", "1", "0"], ["2", "0", "1"])]:
            with self.subTest(costs=costs, benefits=benefits):
                result = scenarios.calculate_variant({
                    "initial_cost": "0", "recurring_costs": [line("run", costs)],
                    "recurring_benefits": [line("uneven", benefits)],
                }, 3)
                self.assertEqual(result["payback_status"], "ACHIEVED")
                self.assertEqual(result["payback_years"], "0")
                self.assertIsNone(result["annual_net_benefit"])

    def test_uneven_deficit_still_requires_recovery(self):
        result = scenarios.calculate_variant({
            "initial_cost": "0", "recurring_costs": [line("run", ["0", "10", "0"])],
            "recurring_benefits": [line("benefit", ["0", "0", "10"])],
        }, 3)
        self.assertEqual(result["payback_status"], "ACHIEVED")
        self.assertEqual(result["payback_years"], "3")
        self.assertEqual([row["cumulative_cash_flow"] for row in result["annual_cash_flows"]], ["0", "-10", "0"])

    def test_three_variant_hand_oracles_and_independent_inventory_release(self):
        fields = scenario_fields(horizon_years=3, variants={
            "LOW": {"initial_cost": "6", "recurring_costs": [line("run", ["2"])],
                    "recurring_benefits": [line("benefit", ["1"])]},
            "BASE": {"initial_cost": "10", "recurring_costs": [line("run", ["1.25"])],
                     "recurring_benefits": [line("benefit", ["0", "5.75", "8"])],
                     "inventory": {"annual_cogs": "73000", "days_reduced": ".5"}},
            "HIGH": {"initial_cost": "10", "recurring_costs": [line("run", ["1"])],
                     "recurring_benefits": [line("benefit", ["6"])]},
        })
        with transaction(self.database, write=True) as connection:
            result = scenarios.create_scenario(connection, self.project, fields)["current_revision"]["results"]
        self.assertEqual(result["LOW"]["tco"], "12")
        self.assertEqual(result["LOW"]["annual_net_benefit"], "-1")
        self.assertEqual(result["LOW"]["roi_ratio"], "-0.75")
        self.assertEqual(result["LOW"]["payback_status"], "NON_POSITIVE_NET")
        self.assertEqual(result["BASE"]["tco"], "13.75")
        self.assertEqual(result["BASE"]["roi_ratio"], "0")
        self.assertEqual(result["BASE"]["payback_years"], "3")
        self.assertEqual(result["BASE"]["inventory_capital_release"], "100")
        self.assertEqual([row["cumulative_cash_flow"] for row in result["BASE"]["annual_cash_flows"]], ["-11.25", "-6.75", "0"])
        self.assertEqual(result["HIGH"]["tco"], "13")
        self.assertEqual(result["HIGH"]["annual_net_benefit"], "5")
        self.assertEqual(result["HIGH"]["roi_ratio"], "0.384615384615")
        self.assertEqual(result["HIGH"]["payback_years"], "2")

    def test_half_even_precision_threshold_and_malformed_amounts(self):
        for value, rounded in [("0.000001", "0"), ("0.000003", "0.000000000002")]:
            with self.subTest(value=value):
                result = scenarios.calculate_variant({
                    "initial_cost": "2000000", "recurring_benefits": [line("benefit", [value])],
                }, 1)
                self.assertEqual(Decimal(result["roi_ratio"]) + Decimal(1), Decimal(rounded))
        extreme = scenarios.calculate_variant({
            "initial_cost": "999999999999999999.999999",
            "recurring_costs": [line("large", ["999999999999999999.999999"])],
        }, 50)
        self.assertEqual(extreme["tco"], "50999999999999999999.999949")
        self.assertEqual(extreme["roi_ratio"], "-1")
        for amount in ["-0.000001", "1e4", "0.0000001", "1000000000000000000", "NaN"]:
            with self.subTest(amount=amount), self.assertRaises(scenarios.InvalidScenario):
                scenarios.calculate_variant({"initial_cost": amount}, 2)

    def setup_report(self, connection):
        source_fields = {
            "title": "合成库存访谈", "type": "INTERVIEW", "origin": "Synthetic store interview",
            "authorization": "LOCAL_ONLY", "stakeholder_id": self.stakeholder, "content": "库存记录已核实。",
        }
        source = discovery.create_source(connection, self.project, source_fields)
        evidence = discovery.create_evidence(
            connection, self.project, source["current_revision"]["id"], "访谈 §1", source_fields["content"],
        )
        rubric = maturity.require_rubric(connection, self.project, 1)
        question_id = rubric["questions"][0]["id"]
        assessment_fields = {
            "name": "合成成熟度", "rubric_version": 1, "priorities": {},
            "answers": {question_id: {"value": 4, "evidence_ids": [evidence["id"]]}},
        }
        assessment = maturity.create_assessment(connection, self.project, assessment_fields)
        scenario = scenarios.create_scenario(connection, self.project, scenario_fields())
        return source, source_fields, assessment, assessment_fields, {
            "assessment_id": assessment["id"], "assessment_revision": 1,
            "scenario_id": scenario["id"], "scenario_revision": 1,
        }

    def test_stale_assessment_cannot_make_approvable_new_report(self):
        with transaction(self.database, write=True) as connection:
            source, source_fields, assessment, assessment_fields, references = self.setup_report(connection)
            prior = reports.create_export(connection, self.project, references, [])
            self.assertEqual(prior["status"], "DRAFT")
            draft_markers = {
                "csv": "Report version,Status,DRAFT",
                "md": "| Status | DRAFT |",
                "html": '<th scope="row">Status</th><td>DRAFT</td>',
            }
            for format_name, marker in draft_markers.items():
                self.assertIn(marker, reports.get_file(connection, self.project, prior["id"], format_name).decode())
            approved = reports.approve_export(connection, self.project, prior["id"], "Reviewer", "Verified")
            prior_bytes = {name: reports.get_file(connection, self.project, approved["id"], name) for name in draft_markers}
            revised_source = discovery.revise_source(connection, self.project, source["id"], 1, {
                **source_fields, "content": "库存记录已修订。",
            })
            stale = reports.create_export(connection, self.project, references, [])
            self.assertEqual(stale["status"], "STALE")
            self.assertEqual(reports.get_export(connection, self.project, stale["id"]), stale)
            self.assertIn(stale, reports.list_exports(connection, self.project, 10, 0))
            for format_name, marker in draft_markers.items():
                payload = reports.get_file(connection, self.project, stale["id"], format_name).decode()
                self.assertIn(marker.replace("DRAFT", "STALE"), payload)
                self.assertNotIn(marker, payload)
            with self.assertRaisesRegex(projects.RecordConflict, "Report inputs changed") as conflict:
                reports.approve_export(connection, self.project, stale["id"], "Reviewer", "Review stale input")
            self.assertEqual(conflict.exception.code, "stale_report")
            revised_evidence = discovery.create_evidence(
                connection, self.project, revised_source["current_revision"]["id"], "访谈 §2", "库存记录已修订。",
            )
            question_id = next(iter(assessment_fields["answers"]))
            maturity.revise_assessment(connection, self.project, assessment["id"], 1, {
                **assessment_fields, "answers": {question_id: {"value": 5, "evidence_ids": [revised_evidence["id"]]}},
            })
            replacement = reports.create_export(connection, self.project, {**references, "assessment_revision": 2}, [])
            self.assertEqual(reports.approve_export(connection, self.project, replacement["id"], "Reviewer", "Verified again")["status"], "APPROVED")

        checkpoint = self.database.parent / "report-checkpoint.sqlite3"
        recovered = self.database.parent / "restored" / "workbench.sqlite3"
        backup(self.database, checkpoint)
        self.assertEqual(restore(checkpoint, recovered)["foreign_keys"], "ok")
        for database in (self.database, recovered):
            with self.subTest(database=database), transaction(database) as connection:
                self.assertEqual(reports.get_export(connection, self.project, stale["id"]), stale)
                self.assertEqual(reports.get_export(connection, self.project, approved["id"]), approved)
                for file in approved["files"]:
                    payload = reports.get_file(connection, self.project, approved["id"], file["format"])
                    self.assertEqual(payload, prior_bytes[file["format"]])
                    self.assertEqual(hashlib.sha256(payload).hexdigest(), file["sha256"])
                for file in stale["files"]:
                    payload = reports.get_file(connection, self.project, stale["id"], file["format"])
                    self.assertEqual(hashlib.sha256(payload).hexdigest(), file["sha256"])

    def test_localized_report_quotes_data_and_preserves_draft_language_and_history(self):
        risk = '合成 Risk, 带"引号"｜comma'
        with transaction(self.database, write=True) as connection:
            _, _, _, _, references = self.setup_report(connection)
        base = f"/projects/{self.project}/exports"
        with server(self.database.parent) as port:
            english = request(port, "POST", base, data={**references, "risks": [risk]}, expected=201)
            original = request(port, "GET", f'{base}/{english["id"]}/files/csv')
            self.assertFalse(original.startswith(BOM_UTF8))
            self.assertIn(b"Report version,Status,DRAFT", original)
            chinese = request(
                port, "POST", base, data={**references, "risks": [risk]}, expected=201,
                accept_language="fr-FR,zh-Hans;q=0.9,en-US;q=0.5",
            )
            self.assertEqual(chinese["status"], "DRAFT")
            self.assertNotIn("export_locale", chinese)
            draft = f'{base}/{chinese["id"]}'
            self.assertEqual(request(port, "GET", draft)["status"], "DRAFT")
            approved = request(
                port, "POST", draft + "/approve", data={"reviewer": "审核员 Reviewer", "reason": "合成签核"},
                expected=201, accept_language="en-US",
            )
            self.assertEqual(approved["status"], "APPROVED")
            files = {
                record["format"]: request(port, "GET", f'{base}/{approved["id"]}/files/{record["format"]}')
                for record in approved["files"]
            }
            self.assertEqual(
                {record["format"]: record["sha256"] for record in approved["files"]},
                {name: hashlib.sha256(data).hexdigest() for name, data in files.items()},
            )
            self.assertTrue(files["csv"].startswith(BOM_UTF8))
            rows = list(csv.reader(io.StringIO(files["csv"].decode("utf-8-sig"))))
            self.assertEqual(rows[0], ["section", "field", "value"])
            self.assertIn(["风险", "报告风险 1", risk], rows)
            self.assertIn(["报告版本", "状态", "已批准"], rows)
            self.assertIn(["成熟度评分与覆盖率", "维度 采购（PROCUREMENT）", "权重 1"], rows)
            self.assertIn("各门店对供应商采购", files["md"].decode("utf-8"))
            html = files["html"].decode("utf-8")
            self.assertIn('lang="zh-CN"', html)
            self.assertIn("审核员 Reviewer", html)
            self.assertEqual(
                request(port, "GET", f'{base}/{english["id"]}/files/csv', accept_language="zh-CN"), original,
            )

    def test_report_completeness_escaping_concurrent_approval_and_restore(self):
        with transaction(self.database, write=True) as connection:
            source, source_fields, _, _, references = self.setup_report(connection)
            for index in range(1, 102):
                requirement = requirements.create_requirement(connection, self.project, {
                    "statement": f"合成库存功能 {index} | <normal>", "category": "INVENTORY", "priority": "HIGH",
                    "stakeholder_id": self.stakeholder, "acceptance_criterion": "可核对", "in_scope": True,
                    "evidence_ids": [],
                })
            draft = reports.create_export(connection, self.project, references, ["+复核风险"])

        barrier = Barrier(2)

        def approve():
            barrier.wait(timeout=10)
            try:
                with transaction(self.database, write=True) as connection:
                    return reports.approve_export(connection, self.project, draft["id"], "Reviewer", "Verified")
            except projects.RecordConflict as conflict:
                return conflict.code

        with ThreadPoolExecutor(max_workers=2) as executor:
            contenders = [executor.submit(approve) for _ in range(2)]
            approvals = [contender.result(timeout=15) for contender in contenders]
        self.assertEqual(approvals.count("already_approved"), 1)
        approved = next(result for result in approvals if isinstance(result, dict))

        with transaction(self.database, write=True) as connection:
            discovery.revise_source(connection, self.project, source["id"], 1, source_fields)
            projects.archive_project(connection, self.project, 1)
            historical = reports.get_export(connection, self.project, approved["id"])
            self.assertEqual(historical, approved)
            files = {file["format"]: reports.get_file(connection, self.project, approved["id"], file["format"])
                     for file in approved["files"]}
        csv_rows = list(csv.reader(io.StringIO(files["csv"].decode())))
        summary = {row[1]: row[2] for row in csv_rows if row[0] == "Requirement and Fit-Gap matrix"}
        self.assertEqual(summary["Coverage"], "0/101 · 0.0000%")
        self.assertIn("101 | <normal>", summary[requirement["uid"]])
        self.assertIn(["Risks", "Report risk 1", "'+复核风险"], csv_rows)
        self.assertIn("101 \\| &lt;normal&gt;", files["md"].decode())
        self.assertIn("101 | &lt;normal&gt;", files["html"].decode())

        exported = self.database.parent / "checkpoint.sqlite3"
        restored = self.database.parent / "restored" / "workbench.sqlite3"
        backup(self.database, exported)
        self.assertEqual(restore(exported, restored)["foreign_keys"], "ok")
        with transaction(restored) as connection:
            self.assertEqual(reports.get_export(connection, self.project, approved["id"]), approved)
            for file in approved["files"]:
                content = reports.get_file(connection, self.project, approved["id"], file["format"])
                self.assertEqual(content, files[file["format"]])
                self.assertEqual(hashlib.sha256(content).hexdigest(), file["sha256"])
