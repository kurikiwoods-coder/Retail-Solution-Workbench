import json
import re
from decimal import Decimal, ROUND_HALF_EVEN, localcontext
from uuid import uuid4

from core.projects import RecordConflict, RecordNotFound, now, require_project

FORMULA_VERSION = "2"
RESULT_QUANTUM = Decimal("0.000000000001")
AMOUNT_PATTERN = re.compile(r"(?:[0-9]{1,18}(?:\.[0-9]{1,6})?|\.[0-9]{1,6})")
ZERO = Decimal("0")


class InvalidScenario(ValueError):
    pass


def _decimal(value, label):
    if not isinstance(value, str) or AMOUNT_PATTERN.fullmatch(value) is None:
        raise InvalidScenario(f"{label} must be a non-negative decimal string with at most 18 integer and 6 fractional digits")
    return Decimal(value)


def _formatted(value):
    if value is None:
        return None
    rounded = value.quantize(RESULT_QUANTUM, rounding=ROUND_HALF_EVEN)
    if rounded == ZERO:
        return "0"
    text = format(rounded, "f").rstrip("0").rstrip(".")
    return text


def _line_amounts(line, horizon, label):
    amounts = line.get("amounts", [])
    if not amounts:
        raise InvalidScenario(f"{label} must include at least one amount")
    if len(amounts) not in {1, horizon}:
        raise InvalidScenario(f"{label} must have one amount or one amount per horizon year")
    values = [_decimal(amount, f"{label} amount") for amount in amounts]
    return values * horizon if len(values) == 1 else values


def calculate_variant(variant, horizon):
    with localcontext() as context:
        context.prec = 80
        return _calculate(variant, horizon)


def _calculate(variant, horizon):
    initial = _decimal(variant.get("initial_cost", "0"), "initial_cost")
    recurring_costs = variant.get("recurring_costs", [])
    recurring_benefits = variant.get("recurring_benefits", [])
    seen = set()
    cost_series = [ZERO] * horizon
    benefit_series = [ZERO] * horizon
    for kind, lines, target in (
        ("cost", recurring_costs, cost_series), ("benefit", recurring_benefits, benefit_series)
    ):
        for line in lines:
            identifier = line.get("id", "")
            if not identifier or identifier in seen:
                raise InvalidScenario("Line IDs must be unique within each variant")
            seen.add(identifier)
            amounts = _line_amounts(line, horizon, f"{kind} line {identifier}")
            for index, amount in enumerate(amounts):
                target[index] += amount
    net_series = [benefit - cost for benefit, cost in zip(benefit_series, cost_series, strict=True)]
    total_benefits = sum(benefit_series, ZERO)
    total_recurring_costs = sum(cost_series, ZERO)
    tco = initial + total_recurring_costs
    annual_net = net_series[0] if all(value == net_series[0] for value in net_series) else None
    if tco == ZERO:
        roi_ratio = None
        roi_status = "ZERO_TCO"
    else:
        roi_ratio = (total_benefits - tco) / tco
        roi_status = "CALCULATED"
    cumulative = -initial
    cash_flows = []
    first_break_even_year = None
    incurred_deficit = initial > ZERO
    for year, (benefits, costs, net) in enumerate(zip(benefit_series, cost_series, net_series, strict=True), 1):
        cumulative += net
        cash_flows.append({
            "year": year, "benefits": _formatted(benefits), "recurring_costs": _formatted(costs),
            "net_benefit": _formatted(net), "cumulative_cash_flow": _formatted(cumulative),
        })
        incurred_deficit = incurred_deficit or cumulative < ZERO
        if first_break_even_year is None and incurred_deficit and cumulative >= ZERO:
            first_break_even_year = Decimal(year)
    payback_method = "STABLE" if annual_net is not None else "YEAR_END_CUMULATIVE"
    if not any(net > ZERO for net in net_series):
        payback_years = None
        payback_status = "NON_POSITIVE_NET"
    elif annual_net is not None:
        payback_years = initial / annual_net if initial <= annual_net * horizon else None
        payback_status = "ACHIEVED" if payback_years is not None else "NOT_REACHED"
    else:
        payback_years = first_break_even_year if incurred_deficit else ZERO
        payback_status = "ACHIEVED" if payback_years is not None else "NOT_REACHED"
    inventory = variant.get("inventory")
    inventory_release = None
    if inventory is not None:
        cogs = _decimal(inventory.get("annual_cogs", "0"), "annual_cogs")
        days = _decimal(inventory.get("days_reduced", "0"), "days_reduced")
        inventory_release = cogs * days / Decimal(365)
    return {
        "annual_cash_flows": cash_flows,
        "annual_net_benefit": _formatted(annual_net),
        "total_benefits": _formatted(total_benefits),
        "total_recurring_costs": _formatted(total_recurring_costs),
        "tco": _formatted(tco),
        "roi_ratio": _formatted(roi_ratio),
        "roi_status": roi_status,
        "payback_years": _formatted(payback_years),
        "payback_status": payback_status,
        "payback_method": payback_method,
        "inventory_capital_release": _formatted(inventory_release),
        "inventory_capital_release_included_in_roi": False,
    }


def _normalize(fields):
    currency = fields.get("currency", "")
    if not isinstance(currency, str) or re.fullmatch(r"[A-Z]{3}", currency) is None:
        raise InvalidScenario("Currency must be a three-letter uppercase code")
    horizon = fields.get("horizon_years")
    if type(horizon) is not int or not 1 <= horizon <= 50:
        raise InvalidScenario("Horizon must be an integer between 1 and 50")
    variants = fields.get("variants") or {}
    if set(variants) != {"LOW", "BASE", "HIGH"}:
        raise InvalidScenario("LOW, BASE and HIGH variants are required")
    for variant in variants.values():
        for line_kind in ("recurring_costs", "recurring_benefits"):
            for line in variant.get(line_kind, []):
                if line.get("currency", currency) != currency:
                    raise InvalidScenario("All line currencies must match the scenario currency")
    results = {key: calculate_variant(variant, horizon) for key, variant in variants.items()}
    return {
        "name": fields["name"], "currency": currency, "horizon_years": horizon,
        "assumptions": fields.get("assumptions", ""), "risks": fields.get("risks", ""),
        "variants": variants, "results": results, "formula_version": FORMULA_VERSION,
    }


def _revision_record(row):
    record = dict(row)
    record["variants"] = json.loads(record.pop("variants_json"))
    record["results"] = json.loads(record.pop("results_json"))
    return record


def _scenario_row(connection, project_id, scenario_id):
    row = connection.execute(
        "SELECT * FROM scenarios WHERE project_id = ? AND id = ?", (project_id, scenario_id)
    ).fetchone()
    if row is None:
        raise RecordNotFound("Scenario not found")
    return row


def require_scenario_revision(connection, project_id, scenario_id, revision):
    row = connection.execute(
        """
        SELECT * FROM scenario_revisions
        WHERE project_id = ? AND scenario_id = ? AND revision = ?
        """,
        (project_id, scenario_id, revision),
    ).fetchone()
    if row is None:
        raise RecordNotFound("Scenario revision not found")
    return _revision_record(row)


def _serialize_scenario(connection, row):
    record = dict(row)
    revision = record.pop("revision")
    record["current_revision"] = require_scenario_revision(connection, row["project_id"], row["id"], revision)
    return record


def require_scenario(connection, project_id, scenario_id):
    return _serialize_scenario(connection, _scenario_row(connection, project_id, scenario_id))


def list_scenarios(connection, project_id, limit, offset):
    require_project(connection, project_id)
    return [_serialize_scenario(connection, row) for row in connection.execute(
        """
        SELECT * FROM scenarios WHERE project_id = ?
        ORDER BY created_at DESC, id LIMIT ? OFFSET ?
        """,
        (project_id, limit, offset),
    )]


def list_scenario_revisions(connection, project_id, scenario_id, limit, offset):
    _scenario_row(connection, project_id, scenario_id)
    return [_revision_record(row) for row in connection.execute(
        """
        SELECT * FROM scenario_revisions WHERE project_id = ? AND scenario_id = ?
        ORDER BY revision DESC LIMIT ? OFFSET ?
        """,
        (project_id, scenario_id, limit, offset),
    )]


def create_scenario(connection, project_id, fields):
    require_project(connection, project_id, active=True)
    normalized = _normalize(fields)
    scenario_id, timestamp = str(uuid4()), now()
    connection.execute(
        "INSERT INTO scenarios VALUES (?, ?, 1, ?, ?)",
        (project_id, scenario_id, timestamp, timestamp),
    )
    _insert_revision(connection, project_id, scenario_id, 1, timestamp, normalized)
    return require_scenario(connection, project_id, scenario_id)


def _insert_revision(connection, project_id, scenario_id, revision, timestamp, normalized):
    connection.execute(
        """
        INSERT INTO scenario_revisions (
            project_id, scenario_id, revision, name, currency, horizon_years, assumptions, risks,
            variants_json, results_json, formula_version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            project_id, scenario_id, revision, normalized["name"], normalized["currency"],
            normalized["horizon_years"], normalized["assumptions"], normalized["risks"],
            json.dumps(normalized["variants"]), json.dumps(normalized["results"]),
            normalized["formula_version"], timestamp,
        ),
    )


def revise_scenario(connection, project_id, scenario_id, revision, fields):
    require_project(connection, project_id, active=True)
    current = _scenario_row(connection, project_id, scenario_id)
    if current["revision"] != revision:
        raise RecordConflict("stale_revision", "The scenario changed. Reload it before saving.")
    normalized = _normalize(fields)
    timestamp = now()
    _insert_revision(connection, project_id, scenario_id, revision + 1, timestamp, normalized)
    connection.execute(
        "UPDATE scenarios SET revision = ?, updated_at = ? WHERE project_id = ? AND id = ?",
        (revision + 1, timestamp, project_id, scenario_id),
    )
    return require_scenario(connection, project_id, scenario_id)
