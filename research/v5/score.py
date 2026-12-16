"""Whole-file challenge. Run after sealing the predictions."""

from collections import Counter
import json, sys
from pathlib import Path


def evaluate(answers, runs):
    counts = Counter()
    cases = {}
    assert len(runs) == len(answers) and {r["id"] for r in runs} == set(answers)
    for run in runs:
        ref = answers[run["id"]]
        assert ref["sha256"] == run["sha256"]
        actual, expected = run["leases"], ref["leases"]
        ranges = lambda entries: [r["pages"] for r in entries]
        c = Counter(
            files=1,
            scope_exact=int(ranges(actual) == ranges(expected)),
            leases=len(expected),
            proposed_leases=len(actual),
            proposed_dates=sum(len(r["dates"]) for r in actual),
            errors=int(bool(run.get("error") or run.get("ocrError")))
            + sum(bool(a.get("error") or a.get("failed")) for a in actual),
        )
        details = []
        for g in expected:
            i, j = g["pages"]
            pred = [a for a in actual if a["pages"] == g["pages"]]
            a = pred[0] if len(pred) == 1 else {}
            c["scoped"] += bool(a)
            match = bool(a) and a.get("holder") == g["holder"]
            c["holders"] += match
            if g["holder"]:
                c["positive_rights"] += 1
                c["right_hits"] += match
            else:
                c["negative_rights"] += 1
                c["false_grants"] += any(
                    x.get("holder") and max(i, x["pages"][0]) <= min(j, x["pages"][1])
                    for x in actual
                )
            if g["holder"] not in ("both", "tenant"):
                c["without_tenant"] += 1
                c["false_tenant"] += any(
                    x.get("holder") in ("both", "tenant")
                    and max(i, x["pages"][0]) <= min(j, x["pages"][1])
                    for x in actual
                )
            period = g.get("notice_months")
            if isinstance(period, int) and period > 0:
                c["periods"] += 1
                secondary = g.get("landlord_notice_months")
                ok = (
                    match
                    and a.get("months") == period
                    and (not secondary or a.get("ownerMonths") == secondary)
                )
                c["period_hits"] += ok
            dates = []
            if g["holder"] in ("tenant", "both") and g.get("date_kind") in (
                "fixed",
                "relative",
            ):
                dates = [("fixed", v) for v in g["explicit_dates"]] + [
                    ("relative", v) for v in g["derived_dates"]
                ]
            if not dates:
                c["without_date"] += 1
                c["false_date_cases"] += any(
                    i <= d["page"] <= j for x in actual for d in x["dates"]
                )
            n = 0
            for kind, value in dates:

                def grounded(d):
                    return (
                        d["value"] == value
                        and d["page"] in g["evidence"]["break_dates"]
                        and (kind != "relative" or d.get("method") == "derived")
                        and (
                            d.get("method") != "derived"
                            or d.get("anchor") in g["evidence"]["anchors"]
                        )
                    )

                hit = bool(a) and any(grounded(d) for d in a["dates"])
                n += hit
                c[kind] += 1
                c[kind + "_hits"] += hit
                c["date_hits"] += hit
                c["dates"] += 1
                c["iso_in_scope"] += any(
                    d["value"] == value for d in a.get("dates", [])
                )
                c["grounded_relaxed"] += any(
                    grounded(d)
                    for x in actual
                    for d in x["dates"]
                    if i <= d["page"] <= j
                )
            if dates:
                c["date_cases"] += 1
                c["complete"] += n == len(dates) == len(a.get("dates", []))
            details.append(
                dict(
                    pages=g["pages"],
                    scope=bool(a),
                    holder=match,
                    expected=len(dates),
                    correct=n,
                )
            )
        c["false_dates"] = c["proposed_dates"] - c["date_hits"]
        counts.update(c)
        cases[run["id"]] = dict(counts=dict(c), detail=details)
    return dict(total=dict(counts), cases=cases)


if __name__ == "__main__":
    labels, results = (json.loads(Path(x).read_text()) for x in sys.argv[1:])
    print(json.dumps(evaluate(labels, results), indent=2))
