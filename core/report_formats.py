import csv
from decimal import Decimal
from functools import partial
from html import escape
from io import StringIO
import re

from core.export_text import option_label, translate
from core.localization import ENGLISH_LOCALE
from core.maturity import localized_question, missing_rubric_dimensions


_DIMENSIONS_ZH = {
    "PROCUREMENT": "采购",
    "INVENTORY": "库存",
    "WAREHOUSE": "仓储",
    "STORE_OPERATIONS": "门店运营",
    "CRM": "客户关系",
    "FINANCE": "财务",
    "DATA_BI": "数据与商业智能",
    "INTEGRATION": "集成",
}


def _dimension_label(dimension, locale):
    if locale == ENGLISH_LOCALE or dimension not in _DIMENSIONS_ZH:
        return dimension
    return f"{_DIMENSIONS_ZH[dimension]}（{dimension}）"


def _display(value, locale):
    if value is None:
        return translate(locale, "N/A")
    if isinstance(value, list):
        return ", ".join(map(str, value)) or "—"
    return str(value)


def _fields(record, labels, locale, *, option_fields=()):
    return [
        (
            translate(locale, label),
            _display(option_label(locale, record.get(key)) if key in option_fields else record.get(key), locale),
        )
        for key, label in labels
    ]


def _sections(snapshot, metadata, locale):
    tr = partial(translate, locale)
    option = partial(option_label, locale)
    project = snapshot["project"]
    customer = snapshot["customer"]
    assessment = snapshot["assessment"]
    scenario = snapshot["scenario"]
    matrix = snapshot["fit_gap"]
    summary = matrix["summary"]
    sections = [
        (tr("Report version"), _fields(metadata, (
            ("status", "Status"), ("series_id", "Series"), ("version", "Version"), ("created_at", "Created"),
            ("reviewer", "Reviewer"), ("reason", "Approval reason"),
        ), locale, option_fields=("status",))),
        (tr("Project summary"), [
            (tr("Customer"), customer["name"] if customer else tr("N/A")),
            *_fields(project, (
                ("name", "Project"), ("id", "Project ID"), ("revision", "Project revision"),
                ("store_count", "Store count"), ("scope", "Scope included"),
                ("exclusions", "Scope excluded"), ("systems", "Systems"),
            ), locale),
            *[(item["name"], " · ".join(part for part in (item["role"], option(item["status"]), item["notes"]) if part))
              for item in snapshot["stakeholders"]],
        ]),
        (tr("Maturity scores and coverage"), [
            *_fields(assessment, (
                ("name", "Assessment"), ("assessment_id", "Assessment ID"),
                ("revision", "Assessment revision"), ("rubric_version", "Rubric version"),
            ), locale),
            *_maturity_rows(assessment, snapshot["rubric"], locale),
        ]),
        (tr("Requirement and Fit-Gap matrix"), [
            (tr("Coverage"), f'{summary["numerator"]}/{summary["denominator"]} · {_percent(summary["coverage"], locale)}'),
            (tr("Critical blockers"), str(summary["critical_blockers"])),
            (tr("Review boundary"), tr("Only current human approvals classify coverage. Draft, rejected and stale decisions are UNKNOWN.")),
            *[(option(category), str(count)) for category, count in summary["category_counts"].items()],
            *[item for row in matrix["rows"] for item in _matrix_rows(row, locale)],
        ]),
        (tr("Business value and scenarios"), [
            *_fields(scenario, (
                ("name", "Scenario"), ("scenario_id", "Scenario ID"), ("revision", "Scenario revision"),
                ("formula_version", "Formula version"), ("currency", "Currency"), ("horizon_years", "Horizon (years)"),
            ), locale),
            (tr("Calculation"), tr("Nominal, undiscounted cash flows. Inventory capital release is a separate one-time measure.")),
            *[item for label in ("LOW", "BASE", "HIGH") for item in _variant_rows(scenario, label, locale)],
        ]),
        (tr("Assumptions"), [
            (tr("Project"), _display(project["assumptions"], locale)),
            (tr("Scenario"), _display(scenario["assumptions"], locale)),
        ]),
        (tr("Risks"), [(tr("Scenario"), _display(scenario["risks"], locale)), *[
            (tr("Report risk {index}", index=index), risk) for index, risk in enumerate(snapshot["risks"], 1)
        ]]),
        (tr("Provenance"), _provenance(snapshot, locale)),
    ]
    return sections


def _percent(value, locale):
    return translate(locale, "N/A") if value is None else f"{Decimal(str(value)):.4%}"


def _maturity_rows(assessment, rubric, locale=ENGLISH_LOCALE):
    tr = partial(translate, locale)
    result = assessment["result"]
    rows = []
    missing = missing_rubric_dimensions(rubric["questions"])
    if missing:
        rows.append((tr("Rubric completeness"), tr(
            "INCOMPLETE · Dimensions without questions: {dimensions}",
            dimensions=", ".join(_dimension_label(dimension, locale) for dimension in missing),
        )))
    for label, stats in [("Overall", result["overall"]), *result["dimensions"].items()]:
        display_label = tr("Overall") if label == "Overall" else _dimension_label(label, locale)
        if label in missing:
            rows.append((display_label, tr("No questions configured")))
            continue
        coverage = tr("INCOMPLETE") if label == "Overall" and missing else _percent(stats["coverage"], locale)
        score = option_label(locale, "UNKNOWN") if stats["score"] is None else str(stats["score"])
        rows.append((display_label, tr(
            "Score {score}; coverage {answered}/{applicable} ({coverage}); UNKNOWN {unknown}; N/A {not_applicable}",
            score=score, coverage=coverage, answered=stats["answered"], applicable=stats["applicable"],
            unknown=stats["unknown"], not_applicable=stats["not_applicable"],
        )))
    for dimension in rubric["dimensions"]:
        rows.append((
            tr("Dimension {dimension}", dimension=_dimension_label(dimension["id"], locale)),
            tr("Weight {weight}", weight=dimension["weight"]),
        ))
    for question in rubric["questions"]:
        identifier = question["id"]
        answer = assessment["answers"][identifier]
        rows.append((identifier, tr(
            "{prompt} · {answer} · Weight {weight} · Evidence {evidence}",
            prompt=localized_question(question, locale)["prompt"], answer=option_label(locale, answer["value"]),
            weight=question["weight"], evidence=_display(answer.get("evidence_ids", []), locale),
        )))
    for dimension, priority in assessment["priorities"].items():
        rows.append((tr("{dimension} priority", dimension=_dimension_label(dimension, locale)), tr(
            "Impact {impact} · Feasibility {feasibility} · {rationale}",
            impact=priority["impact"], feasibility=priority["feasibility"], rationale=priority["rationale"],
        )))
    return rows


def _matrix_rows(row, locale):
    tr = partial(translate, locale)
    option = partial(option_label, locale)
    requirement = row["requirement"]
    current = requirement["current_revision"]
    uid = requirement["uid"]
    review = row["review"]
    rows = [
        (uid, f'{option(row["effective_category"])} · {option(row["review_state"])} · '
              f'{tr("In scope" if current["in_scope"] else "Out of scope")} · {current["statement"]}'),
        *[(f"{uid} {label}", value) for label, value in _fields(current, (
            ("revision", "revision"), ("category", "domain"), ("priority", "priority"),
            ("stakeholder_id", "stakeholder"), ("acceptance_criterion", "acceptance criterion"),
            ("evidence_ids", "evidence"),
        ), locale, option_fields=("priority",))],
    ]
    if review:
        rows.extend((f"{uid} {label}", value) for label, value in _fields(review, (
            ("id", "review ID"), ("requirement_revision", "reviewed requirement revision"),
            ("status", "saved decision"), ("category", "saved classification"),
            ("reviewer", "reviewer"), ("rationale", "rationale"), ("assumptions", "assumptions"),
            ("constraints", "constraints"), ("critical_blocker", "critical blocker"),
            ("invalidated_reason", "invalidation"), ("invalidated_at", "invalidation time"),
        ), locale, option_fields=("status", "category", "critical_blocker")))
    for candidate in row.get("reviewed_candidates", []):
        rows.append((f'{uid} {tr("reviewed candidate")}', (
            f'{candidate["id"]} · {candidate["capability_id"]}/{candidate["capability_revision"]} · {option(candidate["origin"])}'
        )))
    if "reviewed_requirement" in row:
        rows.append((f'{uid} {tr("previously reviewed evidence")}', _display(row["reviewed_requirement"]["evidence_ids"], locale)))
    return rows


def _variant_rows(scenario, label, locale):
    tr = partial(translate, locale)
    variant = scenario["variants"][label]
    result = scenario["results"][label]
    display_label = label if locale == ENGLISH_LOCALE else {"LOW": "低位情景", "BASE": "基准情景", "HIGH": "高位情景"}[label]
    rows = [
        (tr("{scenario} initial cost", scenario=display_label), variant["initial_cost"]),
        *[(f"{display_label} {name}", value) for name, value in _fields(result, (
            ("tco", "TCO"), ("total_benefits", "total benefits"), ("roi_status", "ROI status"),
            ("payback_years", "payback (years)"), ("payback_status", "payback status"),
            ("payback_method", "payback timing"), ("inventory_capital_release", "inventory capital release"),
        ), locale, option_fields=("roi_status", "payback_status", "payback_method"))],
        (tr("{scenario} ROI", scenario=display_label), _percent(result["roi_ratio"], locale)),
    ]
    for flow in result["annual_cash_flows"]:
        rows.append((tr("{scenario} year {year}", scenario=display_label, year=flow["year"]), tr(
            "Net benefit {net} · benefits {benefits} · recurring costs {costs} · cumulative cash flow {cumulative}",
            net=flow["net_benefit"], benefits=flow["benefits"], costs=flow["recurring_costs"],
            cumulative=flow["cumulative_cash_flow"],
        )))
    for group, name in (("recurring_costs", "cost"), ("recurring_benefits", "benefit")):
        for line in variant[group]:
            rows.append((f'{display_label} {tr(name)} {line["id"]}', (
                f'{line["label"]} · {_display(line["amounts"], locale)} {line["currency"]} · {line.get("assumption", "")}'
            )))
    inventory = variant.get("inventory")
    if inventory:
        rows.append((tr("{scenario} inventory inputs", scenario=display_label), tr(
            "Annual COGS {cogs} · days reduced {days}", cogs=inventory["annual_cogs"], days=inventory["days_reduced"],
        )))
    return rows


def _provenance(snapshot, locale):
    tr = partial(translate, locale)
    option = partial(option_label, locale)
    source_revision = tr("Source revision")
    rows = []
    for identifier, snippet in snapshot["evidence"].items():
        rows.append((f'{tr("Evidence")} {identifier}', (
            f'{snippet["locator"]} · {snippet["excerpt"]} · {option(snippet["status"])} · '
            f'{source_revision} {snippet["source_revision_id"]} · SHA-256 {snippet["sha256"]}'
        )))
    for identifier, source in snapshot["sources"].items():
        state = option(source["source_status"])
        if source["revision"] != source["current_revision"]:
            state += f' · {option("STALE")}'
        rows.append((f"{source_revision} {identifier}", (
            f'{source["title"]} · {source["origin"]} · {source["source_id"]} · v{source["revision"]} · '
            f'{state} · SHA-256 {source["sha256"]}'
        )))
    for identifier, capability in snapshot["capabilities"].items():
        rows.append((f'{tr("Capability")} {identifier}', (
            f'{capability["product"]} · {capability["module"]} · {capability["product_version"]} · '
            f'{option(capability["verification_state"])} · {option(capability["validity"])} · {capability["statement"]} · '
            f'{capability["constraints"]} · {source_revision} {capability["source_revision_id"]}'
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


def _markdown(sections, locale):
    tr = partial(translate, locale)
    output = [f'# {tr("Retail Solution Workbench report")}']
    for name, rows in sections:
        output.extend((f"\n## {name}", "", f'| {tr("Field")} | {tr("Value")} |', "| --- | --- |"))
        output.extend(f"| {_markdown_cell(label)} | {_markdown_cell(value)} |" for label, value in rows)
    return "\n".join(output) + "\n"


def _html(sections, locale):
    title = translate(locale, "Retail Solution Workbench report")
    language = "en" if locale == ENGLISH_LOCALE else locale
    output = [f'<!doctype html><html lang="{language}"><meta charset="utf-8"><title>{title}</title>',
              "<style>body{margin:2rem auto;padding:0 1rem;max-width:75rem;font:16px system-ui;color:#182230}"
              "table{width:100%;border-collapse:collapse}td,th{padding:.5rem;text-align:left;"
              "border-bottom:1px solid #d0d5dd;vertical-align:top;overflow-wrap:anywhere}"
              f"th{{width:22%}}h2{{margin-top:2rem}}</style><main><h1>{title}</h1>"]
    for name, rows in sections:
        output.append(f"<section><h2>{escape(name)}</h2><table>")
        output.extend(f'<tr><th scope="row">{escape(label)}</th><td>{escape(value)}</td></tr>' for label, value in rows)
        output.append("</table></section>")
    output.append("</main></html>\n")
    return "\n".join(output)


def render(snapshot, metadata, *, locale=ENGLISH_LOCALE):
    sections = _sections(snapshot, metadata, locale)
    return {
        "csv": _csv(sections).encode("utf-8-sig" if locale != ENGLISH_LOCALE else "utf-8"),
        "md": _markdown(sections, locale).encode("utf-8"),
        "html": _html(sections, locale).encode("utf-8"),
    }
