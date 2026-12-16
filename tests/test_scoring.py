"""Regression checks for the measurement, separate from the PDF reader."""

import copy
import json
import unittest
from pathlib import Path

from tools.score_reader import score

ROOT = Path(__file__).resolve().parents[1]
REFERENCE = json.loads((ROOT / "tests/reference4.json").read_text())
CORPUS = ROOT / "research/reader"


def sample(name):
    return json.loads((CORPUS / (name + ".json")).read_text())


class ScoringTests(unittest.TestCase):
    def setUp(self):
        self.inputs = {r["id"]: r for r in sample("retest-expert")}

    def test_different_bytes_and_duplicate_rejected(self):
        first = self.inputs["K"]
        with self.assertRaises(ValueError):
            score([first, first], REFERENCE)
        with self.assertRaises(ValueError):
            score([dict(first, sha256="0" * 64)], REFERENCE)

    def test_partial_scope_cannot_earn_holder_credit(self):
        original = self.inputs["K"]
        self.assertEqual(score([original], REFERENCE)["totals"]["grants"], 1)
        changed = copy.deepcopy(original)
        changed["leases"][0]["pages"][0] += 1
        result = score([changed], REFERENCE)["totals"]
        for k in ("scopes", "grants", "periods", "explicit", "conditions"):
            self.assertEqual(result[k], 0)

    def test_dates_and_conditions_require_evidence_pages(self):
        record = self.inputs["N"]
        instrument = record["leases"][0]
        instrument["dates"][0][1] = 1
        instrument["conditions"] = [["vacant", 2]]
        result = score([record], REFERENCE)["totals"]
        self.assertEqual(result["explicit"], 0)
        self.assertEqual(result["conditions"], 0)
        self.assertEqual(result["spurious_conditions"], 1)

    def test_different_party_periods(self):
        record = self.inputs["P"]
        self.assertEqual(score([record], REFERENCE)["totals"]["periods"], 1)
        instrument = record["leases"][0]
        instrument["other"]["notice"] = instrument["values"]["notice"]
        self.assertEqual(score([record], REFERENCE)["totals"]["periods"], 0)

    def test_unsupported_zero_counts_as_an_unwarranted_price(self):
        record = self.inputs["Q"]
        record["leases"][0]["values"] = dict(right="tenant", payment=0)
        result = score([record], REFERENCE)["totals"]
        self.assertEqual(result["unwarranted_prices"], 1)
        self.assertEqual(result["negative_grants"], 1)

    def test_rounds_keep_the_same_documents_and_digests(self):
        seen = set()
        for trial in ("first", "followup", "last"):
            names = [trial, "retest" if trial == "first" else trial + "-retest"]
            original, rerun = [sample(name + "-expert") for name in names]
            score(original, REFERENCE)
            score(rerun, REFERENCE)
            sources = {d["sha256"] for d in original}
            self.assertEqual(sources, {d["sha256"] for d in rerun})
            self.assertTrue(seen.isdisjoint(sources))
            seen.update(sources)
        self.assertEqual(seen, {x["sha256"] for x in REFERENCE.values()})
