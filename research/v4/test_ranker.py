"""Small local checks. Testing does not require a dataset download or a GPU."""

import hashlib
import json
import unittest

from corpus import ROOT, windows
from ranker import BINS, clause_score, features, rank_bonus, load


class TestRanker(unittest.TestCase):
    def test_frozen_model(self):
        self.assertEqual(len(load()["weights"]), BINS)
        fn = ROOT / "ranker.js"
        sha = hashlib.sha256(fn.read_bytes()).hexdigest()
        self.assertEqual(
            json.loads((ROOT / "validation.json").read_text())["ranker_sha256"], sha
        )
        self.assertEqual(json.loads((ROOT / "test.json").read_text())["sha256"], sha)
        release = ROOT.parent.parent / "docs/ranker.js"
        if release.exists():
            self.assertEqual(release.read_bytes(), fn.read_bytes())

    def test_no_split_overlap(self):
        sets = json.loads((ROOT / "split.json").read_text())
        self.assertEqual(len(sets["test"]), 102)
        seen = set()
        for split, identifiers in sets.items():
            self.assertFalse(seen.intersection(identifiers))
            seen.update(identifiers)
        self.assertEqual(len(seen), 509)

    def test_aliases(self):
        self.assertEqual(
            features("Tenant may terminate the lease with 90 days notice"),
            features("Party may terminate the agreement with 6 months notice"),
        )
        self.assertNotEqual(features("may terminate"), features("terminate may"))
        self.assertTrue(all(i < BINS for i in features("If and only if")))

    def test_offsets(self):
        text = "Split\nline. Tenant may terminate.\nAgreement ends on a break date."
        offsets = list(windows(text))
        self.assertEqual(
            [text[a:b] for a, b, _, _ in offsets], ["terminate", "break date"]
        )
        self.assertTrue(all("\n" not in clip for a, b, clip, score in offsets))

    def test_score_domain(self):
        for x in [
            "",
            "x " * 5000,
            "£300,000 is rent",
            "Termination",
            "Landlord may terminate the lease.",
        ]:
            score = clause_score(x)
            self.assertGreaterEqual(score, 0)
            self.assertLessEqual(score, 1)
            self.assertAlmostEqual(6 * score, rank_bonus(x))


if __name__ == "__main__":
    unittest.main()
