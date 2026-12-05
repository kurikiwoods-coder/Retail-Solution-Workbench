import unittest
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory

from core import projects, scenarios
from core.database import inspect_database, migrate, transaction


class ScenarioValueTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.database = Path(folder.name) / "workbench.sqlite3"
        migrate(self.database)
        with transaction(self.database, write=True) as connection:
            self.project = projects.create_project(connection, "Synthetic M05 chain")["id"]
            self.other = projects.create_project(connection, "Synthetic M05 other")["id"]

    @staticmethod
    def fields(**changes):
        variants = {}
        for key in ("LOW", "BASE", "HIGH"):
            variants[key] = {
                "initial_cost": "100000", "recurring_costs": [{
                    "id": "run", "label": "Annual recurring costs", "currency": "USD", "amounts": ["10000"],
                }], "recurring_benefits": [{
                    "id": "benefit", "label": "Annual benefits", "currency": "USD", "amounts": ["60000"],
                }], "inventory": {"annual_cogs": "3650000", "days_reduced": "5"},
            }
        variants.update(changes.pop("variants", {}))
        return {
            "name": "Base value case", "currency": "USD", "horizon_years": 3,
            "assumptions": "Synthetic assumptions", "risks": "Synthetic risks", "variants": variants, **changes,
        }

    def test_golden_calculation_inventory_release_and_provenance(self):
        with transaction(self.database, write=True) as connection:
            scenario = scenarios.create_scenario(connection, self.project, self.fields())
            result = scenario["current_revision"]["results"]["BASE"]
            self.assertEqual(result["total_benefits"], "180000")
            self.assertEqual(result["total_recurring_costs"], "30000")
            self.assertEqual(result["tco"], "130000")
            self.assertEqual(result["annual_net_benefit"], "50000")
            self.assertEqual(result["roi_ratio"], "0.384615384615")
            self.assertEqual(result["payback_years"], "2")
            self.assertEqual(result["payback_status"], "ACHIEVED")
            self.assertEqual(result["payback_method"], "STABLE")
            self.assertEqual(result["inventory_capital_release"], "50000")
            self.assertFalse(result["inventory_capital_release_included_in_roi"])
            self.assertEqual(result["annual_cash_flows"][2]["cumulative_cash_flow"], "50000")
            self.assertEqual(scenarios.require_scenario_revision(connection, self.project, scenario["id"], 1),
                             scenario["current_revision"])

    def test_zero_negative_uneven_and_horizon_validation(self):
        with transaction(self.database, write=True) as connection:
            zero = scenarios.create_scenario(connection, self.project, self.fields(
                horizon_years=2,
                variants={key: {
                    "initial_cost": "0", "recurring_costs": [], "recurring_benefits": [],
                    "inventory": None,
                } for key in ("LOW", "BASE", "HIGH")},
            ))
            zero_result = zero["current_revision"]["results"]["BASE"]
            self.assertEqual(zero_result["tco"], "0")
            self.assertIsNone(zero_result["roi_ratio"])
            self.assertEqual(zero_result["roi_status"], "ZERO_TCO")
            self.assertEqual(zero_result["payback_status"], "NON_POSITIVE_NET")
            uneven = scenarios.create_scenario(connection, self.project, self.fields(
                horizon_years=3,
                variants={key: {
                    "initial_cost": "100", "recurring_costs": [], "recurring_benefits": [{
                        "id": "uneven", "label": "Uneven", "currency": "USD", "amounts": ["0", "20", "100"],
                    }], "inventory": None,
                } for key in ("LOW", "BASE", "HIGH")},
            ))
            uneven_result = uneven["current_revision"]["results"]["BASE"]
            self.assertIsNone(uneven_result["annual_net_benefit"])
            self.assertEqual(uneven_result["payback_method"], "YEAR_END_CUMULATIVE")
            self.assertEqual(uneven_result["payback_years"], "3")
            self.assertEqual(uneven_result["payback_status"], "ACHIEVED")
            no_break_even = scenarios.create_scenario(connection, self.project, self.fields(
                variants={key: {
                    "initial_cost": "100", "recurring_costs": [], "recurring_benefits": [{
                        "id": "small", "label": "Small", "currency": "USD", "amounts": ["1"],
                    }], "inventory": None,
                } for key in ("LOW", "BASE", "HIGH")},
            ))
            self.assertEqual(no_break_even["current_revision"]["results"]["BASE"]["payback_status"], "NOT_REACHED")
            with self.assertRaises(scenarios.InvalidScenario):
                scenarios.create_scenario(connection, self.project, self.fields(
                    variants={key: {
                        "initial_cost": "-1", "recurring_costs": [], "recurring_benefits": [], "inventory": None,
                    } for key in ("LOW", "BASE", "HIGH")},
                ))
            with self.assertRaises(scenarios.InvalidScenario):
                scenarios.create_scenario(connection, self.project, self.fields(
                    variants={key: {
                        "initial_cost": "1", "recurring_costs": [], "recurring_benefits": [{
                        "id": "wrong", "label": "Wrong", "currency": "EUR", "amounts": ["1"],
                        }], "inventory": None,
                    } for key in ("LOW", "BASE", "HIGH")},
                ))
            with self.assertRaisesRegex(scenarios.InvalidScenario, "per horizon year"):
                scenarios.create_scenario(connection, self.project, self.fields(
                    variants={key: {
                        "initial_cost": "1", "recurring_costs": [], "recurring_benefits": [{
                            "id": "wrong", "label": "Wrong", "currency": "USD", "amounts": ["1", "2"],
                        }], "inventory": None,
                    } for key in ("LOW", "BASE", "HIGH")},
                ))

    def test_duplicate_line_ids_mixed_currency_horizon_and_revision_conflict(self):
        with transaction(self.database, write=True) as connection:
            duplicate = self.fields(variants={key: {
                "initial_cost": "1", "recurring_costs": [{
                    "id": "same", "label": "One", "currency": "USD", "amounts": ["1"],
                }], "recurring_benefits": [{
                    "id": "same", "label": "Two", "currency": "USD", "amounts": ["2"],
                }], "inventory": None,
            } for key in ("LOW", "BASE", "HIGH")})
            with self.assertRaises(scenarios.InvalidScenario):
                scenarios.create_scenario(connection, self.project, duplicate)
            scenario = scenarios.create_scenario(connection, self.project, self.fields())
            changed = self.fields(name="Revised value case")
            revised = scenarios.revise_scenario(connection, self.project, scenario["id"], 1, changed)
            self.assertEqual(revised["current_revision"]["revision"], 2)
            self.assertEqual(revised["current_revision"]["name"], "Revised value case")
            with self.assertRaises(projects.RecordConflict):
                scenarios.revise_scenario(connection, self.project, scenario["id"], 1, self.fields())
            with self.assertRaises(projects.RecordNotFound):
                scenarios.require_scenario(connection, self.other, scenario["id"])
            self.assertEqual(len(scenarios.list_scenario_revisions(connection, self.project, scenario["id"], 20, 0)), 2)
        self.assertEqual(inspect_database(self.database)["foreign_keys"], "ok")

    def test_no_float_rounding_drift(self):
        result = scenarios.calculate_variant({
            "initial_cost": "0.1", "recurring_costs": [], "recurring_benefits": [{
                "id": "fraction", "label": "Fraction", "currency": "USD", "amounts": ["0.2"],
            }], "inventory": None,
        }, 3)
        self.assertEqual(result["total_benefits"], "0.6")
        self.assertEqual(result["annual_net_benefit"], "0.2")
        self.assertEqual(Decimal(result["roi_ratio"]), Decimal("5"))
        self.assertEqual(result["payback_years"], "0.5")


if __name__ == "__main__":
    unittest.main()
