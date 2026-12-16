"""Black-box checks, including integer arithmetic and an independent frontier oracle."""

import json
import unittest
from decimal import Decimal
from pathlib import Path

if __package__:
    from .pareto import OPTIONS, comparisons, dominates, evaluate
else:
    from pareto import OPTIONS, comparisons, dominates, evaluate


def by_desk(result):
    return {r["capacity_a"]: r for r in result["rows"]}


class PlanningTests(unittest.TestCase):
    def test_v1_replay_and_new_quotes(self):
        before = evaluate(231, 105188.50, 3, True)
        after = evaluate(235, 105188.50, 3, True)
        a, b = by_desk(before), by_desk(after)
        self.assertEqual([a[260]["margin"], b[260]["margin"]], [3, -1])
        self.assertEqual([a[260]["peak_all"], b[260]["peak_all"]], [488, 492])
        self.assertEqual([b[260]["utilisation_a_pct"], b[260]["utilisation_all_pct"]], [90.4, 87.9])
        self.assertEqual(after["min_desks_a"], 262)
        self.assertEqual(b[270]["margin"], 8)
        self.assertEqual(b[260]["saving_gbp"], 299811.5)
        self.assertEqual(b[270]["saving_gbp"], 149811.5)
        self.assertEqual(b[350]["cost_gbp"], 4575000)
        self.assertEqual([r["capacity_a"] for r in OPTIONS if r["extra"]], [265, 285])
        self.assertEqual(before["frontier"], [260, 270, 285, 350])
        self.assertEqual(after["frontier"], [270, 285, 350])
        self.assertEqual(b[265]["dominated_by"], [270])
        self.assertEqual(b[260]["status"], "over_limit")
        self.assertFalse(b[260]["pareto"])
        self.assertLess(b[285]["saving_gbp"], 0)

    def test_lease_evidence_not_implied(self):
        for assumed in (False, None):
            result = evaluate(231, 0, 3, assumed)
            self.assertEqual(result["frontier"], [350])
            for row in result["rows"][1:]:
                self.assertEqual(row["status"], "hold")
                self.assertFalse(row["feasible"])
                self.assertFalse(row["pareto"])
        rows = by_desk(evaluate(235, 0, 3, False))
        self.assertEqual(rows[260]["breaches"], ["A"])
        self.assertEqual(rows[260]["status"], "hold")

    def test_missing_inputs_and_zero_fee(self):
        unknown = evaluate(231, None, 3, True)
        self.assertEqual(unknown["frontier"], [350])
        for row in unknown["rows"][1:]:
            for field in ("cost_pence", "cost_gbp", "saving_gbp"):
                self.assertIsNone(row[field])
        self.assertEqual(by_desk(evaluate(231, 0, 3, True))[260]["saving_gbp"], 405000)
        for kwargs in (dict(peak_a=None), dict(peak_b=None), dict(peak_c=None),
                       dict(horizon_years=None)):
            result = evaluate(**kwargs, lease_ok=True, break_payment_gbp=100)
            self.assertEqual(result["frontier"], [])
            self.assertTrue(all(row["status"] == "hold" for row in result["rows"]))
        self.assertIsNone(evaluate(None)["min_desks_a"])

    def test_hard_constraints_at_every_site(self):
        for seats, limit in [(260, 234), (265, 238), (270, 243), (285, 256), (350, 315)]:
            yes = by_desk(evaluate(limit, 0, 3, True))[seats]
            no = by_desk(evaluate(limit+1, 0, 3, True))[seats]
            self.assertTrue(yes["feasible"])
            self.assertFalse(no["feasible"])
        for kwargs in (dict(peak_b=181), dict(peak_c=91), dict(peak_a=316)):
            self.assertEqual(evaluate(**kwargs, lease_ok=True, break_payment_gbp=0)["frontier"], [])
        self.assertEqual(evaluate(0, 0, 3, True, peak_b=180, peak_c=90)["min_desks_a"], 0)

    def test_horizon_and_fee(self):
        fee = Decimal("100.005")
        half = by_desk(evaluate(231, fee, 0.5, True))
        self.assertEqual(half[260]["saving_gbp"], -182600.01)
        self.assertEqual(half[270]["saving_gbp"], -207600.01)
        five = by_desk(evaluate(231, fee, 5, True))
        self.assertEqual(five[260]["saving_gbp"], 874899.99)
        self.assertEqual(five[350]["saving_gbp"], 0)
        self.assertEqual(five[270]["saving_gbp"], 624899.99)
        short = evaluate(235, 105188.5, 1, True)
        self.assertEqual(short["frontier"], [270, 285, 350])
        self.assertTrue(all(x["saving_gbp"] < 0 for x in short["rows"][1:]))

    def test_invalid_types_do_not_silently_coerce(self):
        for field, values in {
            "peak_a": (True, "231", -1, 231.1, float("nan")),
            "peak_b": (-1, False), "peak_c": (-1, False),
            "horizon_years": (True, 0, -1, float("inf"), "3", 10**16),
            "break_payment_gbp": (-1, True, "0", float("nan"), float("inf"), 10**20),
            "lease_ok": (1, "false", []),
        }.items():
            for val in values:
                with self.subTest(field=field, value=val):
                    with self.assertRaises(ValueError):
                        evaluate(**{field: val})

    def test_dominance_ties_and_alternatives(self):
        a = by_desk(evaluate(231, 0, 3, True))[270]
        self.assertFalse(dominates(a, a))
        self.assertFalse(dominates(a, dict(a, feasible=False)))
        for key, change in [("cost_pence", 1), ("annual_electricity_kwh", 1), ("margin", -1)]:
            other = dict(a, **{key: a[key] + change})
            self.assertTrue(dominates(a, other))
            self.assertFalse(dominates(other, a))
        trade = dict(a, cost_pence=a["cost_pence"]-1, margin=a["margin"]-1)
        self.assertFalse(dominates(a, trade))
        self.assertFalse(dominates(trade, a))

    def test_frontier_independent_oracle(self):
        # For every A count, compare all candidates directly on cash saved,
        # kWh and headroom. Never call the production dominance predicate.
        for count in range(351):
            result = evaluate(count, 105188.50, 3, True)
            valid = [r for r in result["rows"] if 10*count <= 9*r["capacity_a"]]
            expected = []
            for row in valid:
                beats = [x["capacity_a"] for x in valid if
                         x["saving_gbp"] >= row["saving_gbp"] and
                         x["annual_electricity_kwh"] <= row["annual_electricity_kwh"] and
                         x["margin"] >= row["margin"] and
                         (x["saving_gbp"] > row["saving_gbp"] or
                          x["annual_electricity_kwh"] < row["annual_electricity_kwh"] or
                          x["margin"] > row["margin"])]
                self.assertEqual(row["dominated_by"], sorted(beats))
                if not beats:
                    expected.append(row["capacity_a"])
            self.assertEqual(result["frontier"], sorted(expected))

    def test_web_data_round_trip(self):
        page_data = json.loads(Path(__file__).with_name("comparison.json").read_text(encoding="utf-8"))
        self.assertEqual(page_data, comparisons())
        self.assertEqual(len(page_data["cases"]), 6)
        self.assertEqual(page_data["cases"]["stress"]["frontier"], [285, 350])


if __name__ == "__main__":
    unittest.main()
