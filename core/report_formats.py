import csv
from decimal import Decimal
from html import escape
from io import StringIO
import re

from core.display_brand import DISPLAY_NAME
from core.maturity import missing_rubric_dimensions


def _display(value):
    if value is None:
        return "N/A"
    if isinstance(value, list):
        return ", ".join(map(str, value)) or "—"
    return str(value)


def _fields(record, labels):
    return [(label, _display(record.get(key))) for key, label in labels]


def _sections(snapshot, metadata):
    project = snapshot["project"]
    customer = snapshot["customer"]
    assessment = snapshot["assessment"]
    scenario = snapshot["scenario"]
    matrix = snapshot["fit_gap"]
    summary = matrix["summary"]
    sections = [
        ("Report version", _fields(metadata, (
            ("status", "Status"), ("series_id", "Series"), ("version", "Version"), ("created_at", "Created"),
            ("reviewer", "Reviewer"), ("reason", "Approval reason"),
        ))),
        ("Project summary", [
            ("Customer", customer["name"] if customer else "N/A"),
            *_fields(project, (
                ("name", "Project"), ("id", "Project ID"), ("revision", "Project revision"),
                ("store_count", "Store count"), ("scope", "Scope included"),
                ("exclusions", "Scope excluded"), ("systems", "Systems"),
            )),
            *[(item["name"], " · ".join(part for part in (item["role"], item["status"], item["notes"]) if part))
              for item in snapshot["stakeholders"]],
        ]),
        ("Maturity scores and coverage", [
            *_fields(assessment, (
                ("name", "Assessment"), ("assessment_id", "Assessment ID"),
                ("revision", "Assessment revision"), ("rubric_version", "Rubric version"),
            )),
            *_maturity_rows(assessment, snapshot["rubric"]),
        ]),
        ("Requirement and Fit-Gap matrix", [
            ("Coverage", f'{summary["numerator"]}/{summary["denominator"]} · {_percent(summary["coverage"])}'),
            ("Critical blockers", str(summary["critical_blockers"])),
            ("Review boundary", "Only current human approvals classify coverage. Draft, rejected and stale decisions are UNKNOWN."),
            *[(category, str(count)) for category, count in summary["category_counts"].items()],
            *[item for row in matrix["rows"] for item in _matrix_rows(row)],
        ]),
        ("Business value and scenarios", [
            *_fields(scenario, (
                ("name", "Scenario"), ("scenario_id", "Scenario ID"), ("revision", "Scenario revision"),
                ("formula_version", "Formula version"), ("currency", "Currency"), ("horizon_years", "Horizon (years)"),
            )),
            ("Calculation", "Nominal, undiscounted cash flows. Inventory capital release is a separate one-time measure."),
            *[item for label in ("LOW", "BASE", "HIGH") for item in _variant_rows(scenario, label)],
        ]),
        ("Assumptions", [("Project", _display(project["assumptions"])), ("Scenario", _display(scenario["assumptions"]))]),
        ("Risks", [("Scenario", _display(scenario["risks"])), *[
            (f"Report risk {index}", risk) for index, risk in enumerate(snapshot["risks"], 1)
        ]]),
        ("Provenance", _provenance(snapshot)),
    ]
    return sections


def _percent(value):
    return "N/A" if value is None else f"{Decimal(str(value)):.4%}"


def _maturity_rows(assessment, rubric):
    result = assessment["result"]
    rows = []
    missing = missing_rubric_dimensions(rubric["questions"])
    if missing:
        rows.append(("Rubric completeness", f"INCOMPLETE · Dimensions without questions: {', '.join(missing)}"))
    for label, stats in [("Overall", result["overall"]), *result["dimensions"].items()]:
        if label in missing:
            rows.append((label, "No questions configured"))
            continue
        coverage = "INCOMPLETE" if label == "Overall" and missing else _percent(stats["coverage"])
        rows.append((label, (
            f'Score {_display(stats["score"]) if stats["score"] is not None else "UNKNOWN"}; '
            f'coverage {stats["answered"]}/{stats["applicable"]} ({coverage}); '
            f'UNKNOWN {stats["unknown"]}; N/A {stats["not_applicable"]}'
        )))
    for dimension in rubric["dimensions"]:
        rows.append((f'Dimension {dimension["id"]}', f'Weight {dimension["weight"]}'))
    for question in rubric["questions"]:
        identifier = question["id"]
        answer = assessment["answers"][identifier]
        rows.append((identifier, (
            f'{question["prompt"]} · {answer["value"]} · Weight {question["weight"]} · '
            f'Evidence {_display(answer.get("evidence_ids", []))}'
        )))
    for dimension, priority in assessment["priorities"].items():
        rows.append((f"{dimension} priority", (
            f'Impact {priority["impact"]} · Feasibility {priority["feasibility"]} · {priority["rationale"]}'
        )))
    return rows


def _matrix_rows(row):
    requirement = row["requirement"]
    current = requirement["current_revision"]
    uid = requirement["uid"]
    review = row["review"]
    rows = [
        (uid, f'{row["effective_category"]} · {row["review_state"]} · '
              f'{"In scope" if current["in_scope"] else "Out of scope"} · {current["statement"]}'),
        *[(f"{uid} {label}", value) for label, value in _fields(current, (
            ("revision", "revision"), ("category", "domain"), ("priority", "priority"),
            ("stakeholder_id", "stakeholder"), ("acceptance_criterion", "acceptance criterion"),
            ("evidence_ids", "evidence"),
        ))],
    ]
    if review:
        rows.extend((f"{uid} {label}", value) for label, value in _fields(review, (
            ("id", "review ID"), ("requirement_revision", "reviewed requirement revision"),
            ("status", "saved decision"), ("category", "saved classification"),
            ("reviewer", "reviewer"), ("rationale", "rationale"), ("assumptions", "assumptions"),
            ("constraints", "constraints"), ("critical_blocker", "critical blocker"),
            ("invalidated_reason", "invalidation"), ("invalidated_at", "invalidation time"),
        )))
    for candidate in row.get("reviewed_candidates", []):
        rows.append((f"{uid} reviewed candidate", (
            f'{candidate["id"]} · {candidate["capability_id"]}/{candidate["capability_revision"]} · {candidate["origin"]}'
        )))
    if "reviewed_requirement" in row:
        rows.append((f"{uid} previously reviewed evidence", _display(row["reviewed_requirement"]["evidence_ids"])))
    return rows


def _variant_rows(scenario, label):
    variant = scenario["variants"][label]
    result = scenario["results"][label]
    rows = [
        (f"{label} initial cost", variant["initial_cost"]),
        *[(f"{label} {name}", value) for name, value in _fields(result, (
            ("tco", "TCO"), ("total_benefits", "total benefits"), ("roi_status", "ROI status"),
            ("payback_years", "payback (years)"), ("payback_status", "payback status"),
            ("payback_method", "payback timing"), ("inventory_capital_release", "inventory capital release"),
        ))],
        (f"{label} ROI", _percent(result["roi_ratio"])),
    ]
    for flow in result["annual_cash_flows"]:
        rows.append((f'{label} year {flow["year"]}', (
            f'Net benefit {flow["net_benefit"]} · benefits {flow["benefits"]} · '
            f'recurring costs {flow["recurring_costs"]} · cumulative cash flow {flow["cumulative_cash_flow"]}'
        )))
    for group, name in (("recurring_costs", "cost"), ("recurring_benefits", "benefit")):
        for line in variant[group]:
            rows.append((f'{label} {name} {line["id"]}', (
                f'{line["label"]} · {_display(line["amounts"])} {line["currency"]} · {line.get("assumption", "")}'
            )))
    inventory = variant.get("inventory")
    if inventory:
        rows.append((f"{label} inventory inputs", f'Annual COGS {inventory["annual_cogs"]} · days reduced {inventory["days_reduced"]}'))
    return rows


def _provenance(snapshot):
    rows = []
    for identifier, snippet in snapshot["evidence"].items():
        rows.append((f"Evidence {identifier}", (
            f'{snippet["locator"]} · {snippet["excerpt"]} · {snippet["status"]} · '
            f'Source revision {snippet["source_revision_id"]} · SHA-256 {snippet["sha256"]}'
        )))
    for identifier, source in snapshot["sources"].items():
        state = source["source_status"]
        if source["revision"] != source["current_revision"]:
            state += " · STALE"
        rows.append((f"Source revision {identifier}", (
            f'{source["title"]} · {source["origin"]} · {source["source_id"]} · v{source["revision"]} · '
            f'{state} · SHA-256 {source["sha256"]}'
        )))
    for identifier, capability in snapshot["capabilities"].items():
        rows.append((f"Capability {identifier}", (
            f'{capability["product"]} · {capability["module"]} · {capability["product_version"]} · '
            f'{capability["verification_state"]} · {capability["validity"]} · {capability["statement"]} · '
            f'{capability["constraints"]} · Source revision {capability["source_revision_id"]}'
        )))
    return rows


def _csv_cell(value):
    if value.lstrip().startswith(("=", "+", "-", "@")) or value.startswith(("\t", "\r", "\n")):
        return "'" + value
    return value


def _csv(sections):
    output = StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(("section", "field", "value"))
    for name, rows in sections:
        writer.writerows((_csv_cell(name), _csv_cell(label), _csv_cell(value)) for label, value in rows)
    return output.getvalue()


def _markdown_cell(value):
    value = escape(value, quote=False).replace("\n", " ").replace("\r", " ")
    return re.sub(r"([\\`*{}\[\]()#+.!_|~-])", r"\\\1", value)


def _markdown(sections):
    output = [f"# {DISPLAY_NAME} report"]
    for name, rows in sections:
        output.extend((f"\n## {name}", "", "| Field | Value |", "| --- | --- |"))
        output.extend(f"| {_markdown_cell(label)} | {_markdown_cell(value)} |" for label, value in rows)
    return "\n".join(output) + "\n"


def _html(sections):
    output = [f'<!doctype html><html lang="en"><meta charset="utf-8"><title>{DISPLAY_NAME} report</title>',
              "<style>body{margin:2rem auto;padding:0 1rem;max-width:75rem;font:16px system-ui;color:#182230}"
              "table{width:100%;border-collapse:collapse}td,th{padding:.5rem;text-align:left;"
              "border-bottom:1px solid #d0d5dd;vertical-align:top;overflow-wrap:anywhere}"
              f"th{{width:22%}}h2{{margin-top:2rem}}</style><main><h1>{DISPLAY_NAME} report</h1>"]
    for name, rows in sections:
        output.append(f"<section><h2>{escape(name)}</h2><table>")
        output.extend(f'<tr><th scope="row">{escape(label)}</th><td>{escape(value)}</td></tr>' for label, value in rows)
        output.append("</table></section>")
    output.append("</main></html>\n")
    return "\n".join(output)


def render(snapshot, metadata):
    sections = _sections(snapshot, metadata)
    return {"csv": _csv(sections).encode(), "md": _markdown(sections).encode(), "html": _html(sections).encode()}
