"""Report results for the frozen CUAD split and the exported ranker."""

import hashlib
import json
import subprocess
import numpy as np
from corpus import ROOT, examples, read_archive, windows
from ranker import load
from train import Batch, score_model, save


def evaluate():
    settings = json.loads((ROOT / "validation.json").read_text())
    actual = hashlib.sha256((ROOT / "ranker.js").read_bytes()).hexdigest()
    if actual != settings["ranker_sha256"]:
        raise RuntimeError("Weights do not match the tuning record.")
    groups = examples(*read_archive())
    held = json.loads((ROOT / "split.json").read_text())
    for key in held:
        assert sorted(t["hash"] for t in groups[key]) == held[key]
    test = Batch(groups["test"])
    assert len(test.docs) == 102
    score = score_model(test, load())
    js = """import {clauseScore} from "./ranker.js";
    import {readFileSync} from "node:fs";
    console.log(JSON.stringify(JSON.parse(readFileSync(0,"utf-8")).map(clauseScore)));"""
    browser = np.asarray(
        json.loads(
            subprocess.run(
                ["node", "--input-type=module", "-e", js],
                input=json.dumps(test.x),
                text=True,
                capture_output=True,
                cwd=ROOT,
                check=True,
            ).stdout
        )
    )
    assert np.allclose(score, browser, rtol=0, atol=1e-10)
    thresholds = settings["thresholds"]
    out = dict(
        sha256=actual,
        official_test=test.summary(),
        js_python_max_error=round(float(np.max(np.abs(browser - score))), 16),
    )
    for name, raw in [
        ("baseline", test.base),
        ("model", browser),
        ("combined", test.base + 6 * browser),
    ]:
        cut = thresholds[name]
        out[name] = test.metrics(raw, cut)
        # FPR for any automatic flag on a negative contract. Search itself
        # displays ranked passages without promoting them to confirmed facts.
        i = 0
        false_count = 0
        n = 0
        for doc in test.docs:
            count = sum(1 for _ in windows(doc["text"]))
            if not doc["spans"]:
                n += 1
                false_count += int(np.any(raw[i : i + count] >= cut))
            i += count
        assert i == len(raw)
        out[name]["negative_contracts_flagged"] = false_count
        out[name]["negative_contracts_total"] = n

    # A paired document-level resample, not independent windows. This
    # interval describes this finite sample and ignores drafting-family links.
    def outcomes(scores):
        rows = []
        for group in test.group:
            order = np.argsort(-scores[group], kind="stable")
            positive = np.flatnonzero(test.y[group][order])
            rank = int(positive[0]) + 1 if len(positive) else float("inf")
            rows.append([float(rank == 1), float(rank <= 3), 1 / rank])
        return np.asarray(rows)

    delta = outcomes(test.base + 6 * browser) - outcomes(test.base)
    rng = np.random.default_rng(412)
    boot = delta[rng.integers(0, len(delta), size=(10000, len(delta)))].mean(axis=1)
    out["paired_differences"] = {}
    for j, name in enumerate(("hit1_rate", "hit3_rate", "mrr")):
        out["paired_differences"][name] = dict(
            mean=round(float(delta[:, j].mean()), 6),
            percentile_95=np.round(np.quantile(boot[:, j], [0.025, 0.975]), 6).tolist(),
            wins=int((delta[:, j] > 0).sum()),
            losses=int((delta[:, j] < 0).sum()),
            ties=int((delta[:, j] == 0).sum()),
        )
    print(json.dumps(out, indent=2))
    save("test.json", out)


if __name__ == "__main__":
    evaluate()
