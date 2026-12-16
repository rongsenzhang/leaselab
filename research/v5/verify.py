"""Recheck the public blind results without access to private source PDFs."""

from pathlib import Path
import hashlib
import json
from score import evaluate

root = Path(__file__).resolve().parent


def read(file):
    return json.loads(file.read_bytes())


def check(batch):
    folder = root / batch
    manifest = read(folder / "integrity.json")
    table = read(folder / "summary.json")
    reference = read(folder / "reference.json")
    for file, expected in {
        "reference.json": manifest["published_key"],
        **manifest["predictions"],
    }.items():
        assert (
            hashlib.sha256((folder / file).read_bytes()).hexdigest() == expected
        ), file
    for arm, expected in table.items():
        results = read(folder / arm)
        current = evaluate(reference, results)["total"]
        assert current == expected, arm
        print(
            batch, arm, "matched", current["date_hits"], "of", current["dates"], "dates"
        )
        if batch != "holdout" or arm != "v5-mac.json":
            continue
        # Additional diagnostics, separate from the predeclared endpoints.
        first_three = semantic = sourced = joint = 0
        for row in results:
            (gold,) = reference[row["id"]]["leases"]
            if not gold["holder"]:
                continue
            (pred,) = row["leases"]
            assert pred["pages"] == gold["pages"]
            evidence = gold["evidence"]
            first_three += all(
                set(pred["ranked"][:3]).intersection(evidence[f])
                for f in ("break_dates", "notice_months")
            )
            semantic += pred["semantic"]["months"] == gold["notice_months"]
            holder = pred["holder"] == gold["holder"] and bool(
                set(pred["grantPages"]).intersection(evidence["holder"])
            )
            sourced += holder
            joint += (
                holder
                and pred["months"] == gold["notice_months"]
                and bool(
                    set(pred["periodPages"]).intersection(evidence["notice_months"])
                )
                and sorted(x["value"] for x in pred["dates"])
                == sorted(gold["explicit_dates"])
                and all(x["page"] in evidence["break_dates"] for x in pred["dates"])
            )
        assert (first_three, semantic, sourced, joint) == (6, 5, 4, 1)
        print(
            "Diagnostic counts for six positives", first_three, semantic, sourced, joint
        )
    return {x["sha256"] for x in reference.values()}


if __name__ == "__main__":
    dev = read(root / "development.json")
    primary = check("holdout")
    supplemental = check("extension")
    fingerprints = {d["sha256"] for d in dev.values()} | primary | supplemental
    assert len(fingerprints) == 28 + 9 + 2
    print("New development files and the two trials have 39 distinct digests")
