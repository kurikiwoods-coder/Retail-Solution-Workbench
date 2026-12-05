import argparse
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET
from zipfile import ZipFile

if __name__ == "__main__":
    sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]

from core.backup import backup, restore
from core.database import transaction
from core.processes import render_diagram
from core.solution_formats import SECTIONS, render
from gate1_load_recovery import request, server
from test_m07_knowledge import docx, uploaded


WORD_NAMESPACES = {
    "asvg": "http://schemas.microsoft.com/office/drawing/2016/SVG/main",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
    "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
}
OFFICE_RELATIONSHIP = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def build_fixture(data_dir, restored_dir, output=None):
    with patch.dict(os.environ, {"RETAIL_WORKBENCH_PROVIDER": "fixture"}), server(data_dir) as port:
        def post(path, body, expected=201, accept_language=None):
            return request(port, "POST", path, data=body, expected=expected, accept_language=accept_language)

        project = post("/projects", {"name": "PROJ-B — specialty retail", "store_count": 20,
                                    "scope": "Receiving pilot and inventory exception handling"})
        other = post("/projects", {"name": "Other project"})
        base = f"/projects/{project['id']}"
        foreign = f"/projects/{other['id']}"
        knowledge = base + "/knowledge"
        source = post(knowledge + "/documents", uploaded(
            "receiving.txt", b"Receiving requires manual inspection.\nReceiving always accepts unchecked cases.", True,
        ))
        policy = post(knowledge + "/documents", uploaded("policy.docx", docx()))
        post(knowledge + "/documents", uploaded("limits.md", b"Unsupported: autonomous drone intake.", True))
        results = {}
        for query, status in [("Receiving", "COMPLETED"), ("drone", "ABSTAINED"),
                              ("timeout fixture", "FAILED"), ("malformed fixture", "FAILED")]:
            result = post(knowledge + "/runs", {"task": "REQUIREMENT", "query": query, "authorized": True})
            assert result["status"] == status, result
            results[query] = result
        incoming, unchecked = sorted(results["Receiving"]["candidates"], key=lambda item: item["citation"]["locator"])
        approval = {"reviewer": "Synthetic operations lead", "rationale": "Reviewed the workshop and store policy."}
        finding = post(f'{knowledge}/candidates/{incoming["id"]}/review', {
            "decision": "EDITED", **approval, "statement": "Receive stock only after a documented check.",
            "category": "INVENTORY", "priority": "HIGH", "acceptance_criterion": "Show a recorded exception check.",
        })
        post(f'{knowledge}/candidates/{unchecked["id"]}/review', {"decision": "REJECTED", **approval})
        requirement = request(port, "GET", base + "/requirements/" + finding["review"]["result_id"])
        doc_citation, = request(port, "GET", knowledge + "/search?q=Barcode")
        evidence = post(f'{knowledge}/citations/{doc_citation["chunk_id"]}/evidence', {})
        assert evidence["source_revision_id"] == doc_citation["source_revision_id"]
        assert request(port, "GET", foreign + "/knowledge/search?q=Barcode") == []
        capability = post(base + "/capabilities", {
            "product": "Synthetic receiving platform", "module": "Receiving", "product_version": "1.0",
            "statement": "Barcode receiving", "constraints": "An operator handles unreadable labels.",
            "source_revision_id": evidence["source_revision_id"], "validity": "ACTIVE", "verification_state": "VERIFIED",
        })
        cap = {"id": capability["id"], "revision": 1}
        req = {"id": requirement["id"], "revision": 1}
        match = post(f'{base}/requirements/{req["id"]}/candidates',
                     {"revision": 1, "capability_id": cap["id"], "capability_revision": 1})
        fit_fields = {"revision": 1, "previous_review_id": None, "candidate_ids": [match["id"]],
                      "status": "APPROVED", "category": "CONFIGURATION", **approval,
                      "assumptions": "Synthetic pilot devices", "constraints": "Local trial", "critical_blocker": False}
        review = post(f'{base}/requirements/{req["id"]}/reviews', fit_fields)

        def save_process(kind, revision, title, label):
            return post(f"{base}/processes/{kind}/revisions", {
                "revision": revision, "title": title,
                "nodes": [{"id": "receive", "label": label, "evidence_ids": [evidence["id"]],
                           "requirements": [{"requirement_id": req["id"], "revision": req["revision"]}]},
                          {"id": "inspect", "label": "Check item and record exceptions"}],
                "edges": [{"source": "receive", "target": "inspect", "label": "For each delivery"}],
            })

        first_as_is = save_process("AS_IS", 0, "Current receiving", "Receive cartons from delivery")
        first_to_be = save_process("TO_BE", 0, "Pilot receiving", "Scan carton labels")
        proposals = base + "/solutions/proposals"
        fields = {"title": "Receiving pilot for 20 specialty stores",
                  "as_is_revision": first_as_is["revision"], "to_be_revision": first_to_be["revision"],
                  "options": [
                      {"title": "Barcode intake", "description": "Pilot barcode receiving with operator review.",
                       "selected": True, "capabilities": [cap], "requirements": [req], "evidence_ids": [evidence["id"]]},
                      {"title": "Manual checklist", "description": "Retain the checklist during an outage.",
                       "selected": False, "capabilities": [], "requirements": [req], "evidence_ids": []},
                  ],
                  "scope": "Receiving and exception logging", "exclusions": "Autonomous drone replenishment",
                  "assumptions": "Synthetic fixture and pending pilot sign-off", "dependencies": "Label quality and training",
                  "risks": "Conflicting workshop statements require a store policy check.",
                  "roadmap": "Pilot in two stores, then review the remaining rollout.",
                  "acceptance_criteria": "Operator scans and records a rejected carton without losing the receipt."}
        draft = post(proposals, fields)
        draft_path = f'{proposals}/{draft["id"]}'
        assert draft["approved_child_version"] is None
        draft_files = {item["format"]: request(port, "GET", f'{draft_path}/files/{item["format"]}')
                       for item in draft["files"]}
        approved = post(f"{draft_path}/approve", approval)
        assert approved["status"] == "APPROVED" and approved["parent_id"] == draft["id"]
        assert not approved["stale"] and approved["approved_child_version"] is None
        historical = request(port, "GET", draft_path)
        assert historical["status"] == "DRAFT" and historical["approved_child_version"] == approved["version"]
        assert historical["files"] == draft["files"]
        draft_page = request(port, "GET", proposals + "?limit=1&offset=1")
        assert len(draft_page) == 1 and draft_page[0]["id"] == draft["id"]
        assert draft_page[0]["approved_child_version"] == approved["version"]
        assert post(f"{draft_path}/approve", approval, expected=409)["error"]["code"] == "already_approved"
        paths = {item["format"]: f'{proposals}/{approved["id"]}/files/{item["format"]}' for item in approved["files"]}
        original = {label: request(port, "GET", path) for label, path in paths.items()}
        assert {item["format"]: item["sha256"] for item in approved["files"]} == {
            label: sha256(content).hexdigest() for label, content in original.items()
        }
        for kind in ("AS_IS", "TO_BE"):
            rendered = original[kind + "_SVG"]
            assert ET.fromstring(rendered).tag == "{http://www.w3.org/2000/svg}svg"
            assert rendered == request(port, "GET", f"{base}/processes/{kind}/revisions/1/diagram.svg")
        with ZipFile(BytesIO(original["DOCX"])) as office:
            assert office.testzip() is None
            word = ET.fromstring(office.read("word/document.xml"))
            text = "".join(word.itertext())
            for phrase in ("APPROVED", "Autonomous drone replenishment", "Barcode intake", "Current receiving",
                           "Pilot receiving", "Synthetic operations lead", "Barcode receiving", "REQ-0001"):
                assert phrase in text, phrase
            relationships = ET.fromstring(office.read("word/_rels/document.xml.rels"))
            targets = {relationship.attrib["Id"]: relationship.attrib["Target"]
                       for relationship in relationships.findall("rel:Relationship", WORD_NAMESPACES)
                       if relationship.attrib["Type"] == OFFICE_RELATIONSHIP + "/image"}
            pictures = word.findall(".//w:drawing//asvg:svgBlip", WORD_NAMESPACES)
            assert len(pictures) == 2
            for kind, picture in zip(("AS_IS", "TO_BE"), pictures):
                target = targets[picture.attrib[f"{{{OFFICE_RELATIONSHIP}}}embed"]]
                assert target == f'media/{kind.lower().replace("_", "-")}-v1.svg'
                assert office.read(f"word/{target}") == original[kind + "_SVG"]
        assert original["HTML"].count(b"<svg ") == 2
        localized = post(proposals, {**fields, "title": "门店收货试点 · Receiving pilot"}, accept_language="zh-CN")
        assert not localized["stale"] and "export_locale" not in localized
        localized_approval = post(f'{proposals}/{localized["id"]}/approve', approval, accept_language="en-US")
        localized_paths = {
            file["format"]: f'{proposals}/{localized_approval["id"]}/files/{file["format"]}'
            for file in localized_approval["files"]
        }
        localized_files = {label: request(port, "GET", path) for label, path in localized_paths.items()}
        assert {file["format"]: file["sha256"] for file in localized_approval["files"]} == {
            label: sha256(content).hexdigest() for label, content in localized_files.items()
        }
        assert b'lang="zh-CN"' in localized_files["HTML"]
        assert '已批准 | 版本' in localized_files["HTML"].decode("utf-8")
        assert "现状流程图" in localized_files["HTML"].decode("utf-8")
        assert "Scan carton labels" in localized_files["TO_BE_SVG"].decode("utf-8")
        assert original["TO_BE_SVG"] == request(port, "GET", f"{base}/processes/TO_BE/revisions/1/diagram.svg")
        with ZipFile(BytesIO(localized_files["DOCX"])) as office:
            assert office.testzip() is None
            document = ET.fromstring(office.read("word/document.xml"))
            text = "".join(document.itertext())
            assert all(phrase in text for phrase in ("门店收货试点 · Receiving pilot", "已批准", "验收标准", "选定方案"))
            assert office.read("word/media/to-be-v1.svg") == localized_files["TO_BE_SVG"]
        request(port, "GET", paths["DOCX"].replace(base, foreign, 1), expected=404)
        post(proposals, {**fields, "as_is_revision": 999}, expected=404)
        losing_draft = post(proposals, fields)
        second_process = save_process("TO_BE", 1, "Pilot receiving with confirmation", "Scan and confirm labels")
        assert second_process["revision"] == 2
        post(f'{proposals}/{losing_draft["id"]}/approve', approval, expected=409)
        regenerated = post(proposals, {**fields, "to_be_revision": 2})
        regenerated_approval = post(f'{proposals}/{regenerated["id"]}/approve', approval)
        assert regenerated_approval["version"] > approved["version"]
        post(f'{knowledge}/documents/{source["id"]}/revisions', {
            **uploaded("receiving.txt", b"Receiving requires a recorded scan.", False), "revision": 1,
        })
        post(f'{knowledge}/documents/{policy["id"]}/revisions', {
            **uploaded("policy.docx", docx()), "revision": 1,
        })
        state = request(port, "GET", f'{proposals}/{regenerated_approval["id"]}')
        assert state["status"] == "APPROVED" and state["stale"]
        trace = post(base + "/traceability/exports", {})
        trace_bytes = request(port, "GET", f'{base}/traceability/exports/{trace["id"]}/file')
        assert sha256(trace_bytes).hexdigest() == trace["sha256"]
        for label, path in paths.items():
            assert request(port, "GET", path) == original[label]
        with transaction(data_dir / "workbench.sqlite3") as connection:
            inputs = connection.execute(
                "SELECT source_revision_id, file_name, sha256, content FROM knowledge_attachments WHERE project_id = ?",
                (project["id"],),
            ).fetchall()
            source_hashes = {row["source_revision_id"]: sha256(row["content"]).hexdigest() for row in inputs}
            assert source_hashes == {row["source_revision_id"]: row["sha256"] for row in inputs}
        checkpoint = restored_dir.parent / "fixture-b.sqlite3"
        backed_up = backup(data_dir / "workbench.sqlite3", checkpoint)
        restored = restore(checkpoint, restored_dir / "workbench.sqlite3")
        assert restored["source_sha256"] == backed_up["sha256"]
    with server(data_dir) as restarted_port, server(restored_dir) as restored_port:
        for serving in restarted_port, restored_port:
            historical = request(serving, "GET", draft_path)
            assert historical["approved_child_version"] == approved["version"]
            assert historical["status"] == "STALE" and historical["files"] == draft["files"]
            for label, content in draft_files.items():
                assert request(serving, "GET", f"{draft_path}/files/{label}") == content
            for label, path in paths.items():
                assert request(serving, "GET", path) == original[label]
            for label, path in localized_paths.items():
                assert request(serving, "GET", path) == localized_files[label]
            assert request(serving, "GET", f'{base}/traceability/exports/{trace["id"]}/file') == trace_bytes
    with transaction(restored_dir / "workbench.sqlite3") as connection:
        blobs = connection.execute(
            "SELECT source_revision_id, content FROM knowledge_attachments WHERE project_id = ?", (project["id"],),
        )
        assert {row["source_revision_id"]: sha256(row["content"]).hexdigest() for row in blobs} == source_hashes
    summary = {"status": "PASS", "stores": project["store_count"], "approved_proposal": approved["version"],
               "regenerated_proposal": regenerated_approval["version"], "fit_gap": review["category"],
               "source_sha256": source_hashes, "trace_sha256": trace["sha256"],
               "artifact_sha256": {label: sha256(content).hexdigest() for label, content in original.items()},
               "backup": backed_up, "restore": restored, "restart_and_restore_match": True}
    if output:
        names = {"DOCX": "proposal.docx", "HTML": "proposal.html", "AS_IS_SVG": "as-is.svg", "TO_BE_SVG": "to-be.svg"}
        output.mkdir(parents=True, exist_ok=False)
        for label, name in names.items():
            (output / name).write_bytes(original[label])
        (output / "trace.sdoc").write_bytes(trace_bytes)
        (output / "fixture-b.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return summary


class ProposalTests(unittest.TestCase):
    def test_complete_fixture_b_approval_staleness_and_restore(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            self.assertTrue(build_fixture(root / "live", root / "restored")["restart_and_restore_match"])

    def test_docx_diagram_sizing_and_bilingual_text(self):
        metadata = {"title": "Receiving pilot · 门店收货试点", "status": "APPROVED", "version": 2,
                    "reviewer": "Operations lead · 运营负责人", "rationale": "已复核门店流程"}
        snapshot = {field: "Synthetic scope · 合成样例" for field in SECTIONS}
        snapshot.update(project={"name": "Synthetic retailer · 零售样例"}, options=[], evidence=[])
        tall_nodes = [{"id": f"step-{number}", "label": f"Scan carton labels · 扫描箱标 {number}"}
                      for number in range(1, 33)]
        snapshot["processes"] = [
            {"kind": "AS_IS", "revision": 3, "title": "Current receiving · 当前收货",
             "nodes": [{"id": "receive", "label": "Receive cartons · 接收纸箱"}], "edges": []},
            {"kind": "TO_BE", "revision": 5, "title": "Pilot receiving · 试点收货",
             "nodes": tall_nodes,
             "edges": [{"source": "step-1", "target": "step-32", "label": "发现差异"}]},
        ]
        diagrams = {process["kind"]: render_diagram(process) for process in snapshot["processes"]}
        proposal = render(metadata, snapshot, diagrams)["DOCX"]
        self.assertEqual(proposal, render(metadata, snapshot, diagrams)["DOCX"])
        with ZipFile(BytesIO(proposal)) as package:
            document = ET.fromstring(package.read("word/document.xml"))
            paragraphs = "".join(document.itertext())
            for label in ("门店收货试点", "运营负责人", "当前收货", "试点收货", "扫描箱标 32"):
                self.assertIn(label, paragraphs)
            pictures = document.findall(".//wp:inline", WORD_NAMESPACES)
            self.assertEqual(len(pictures), 2)
            for kind, picture in zip(diagrams, pictures):
                extents = picture.find("wp:extent", WORD_NAMESPACES).attrib
                extent_width, extent_height = map(int, (extents["cx"], extents["cy"]))
                self.assertLessEqual(extent_width, 5943600)
                self.assertLessEqual(extent_height, 5486400)
                svg = ET.fromstring(diagrams[kind])
                width, height = map(int, (svg.attrib["width"], svg.attrib["height"]))
                self.assertLess(abs(extent_width * height - extent_height * width), width)
            self.assertIn("接收纸箱", package.read("word/media/as-is-v3.svg").decode("utf-8"))
            self.assertIn("发现差异", package.read("word/media/to-be-v5.svg").decode("utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run synthetic Fixture B through the actual local API")
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--evidence", type=Path, required=True)
    arguments = parser.parse_args()
    arguments.work.mkdir(parents=True, exist_ok=False)
    print(json.dumps(build_fixture(arguments.work / "live", arguments.work / "restored", arguments.evidence), indent=2))
