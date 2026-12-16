"""Score whole-document prediction files only after sealing them. No model imports."""

import json
import sys
from pathlib import Path


def score(records, refs):
    totals = dict(
        scopes=0,
        grants=0,
        periods=0,
        explicit=0,
        conditions=0,
        spurious_conditions=0,
        unwarranted_prices=0,
        negative_grants=0,
    )
    counts = dict(files=len(records), rights=0, dates=0, conditions=0)
    rows = {}
    if len(set(r["id"] for r in records)) != len(records):
        raise ValueError("Duplicate input")
    for item in records:
        key = item["id"]
        document = refs[key]
        if (
            item["sha256"] != document["sha256"]
            or item["pages"] != document["pages_total"]
        ):
            raise ValueError("Source mismatch")
        ref = document["leases"]
        scopes = [x["pages"] for x in item["leases"]] == [x["pages"] for x in ref]
        totals["scopes"] += int(scopes)
        actual = {tuple(x["pages"]): x for x in item["leases"]}
        rows[key] = dict(scope=scopes, instruments=[])
        for x in item["leases"]:
            if x.get("values", {}).get("payment") is not None and not any(
                y.get("payment_gbp") is not None for y in ref
            ):
                totals["unwarranted_prices"] += 1
        for y in ref:
            x = actual.get(tuple(y["pages"]), {})
            v = x.get("values", {})
            other = x.get("other", {})
            holder = (
                "both"
                if v.get("right") == "tenant" and other.get("right") == "landlord"
                else v.get("right")
            )
            is_grant = y["holder"] is not None
            counts["rights"] += int(is_grant)
            hits = int(is_grant and holder == y["holder"])
            totals["grants"] += hits
            if not is_grant and holder:
                totals["negative_grants"] += 1
            notice = bool(hits and v.get("notice") == y["notice_months"])
            if y["holder"] == "both" and y.get("landlord_notice_months") is not None:
                owner_period = (
                    v.get("notice") if v.get("right") == "both" else other.get("notice")
                )
                notice = notice and owner_period == y["landlord_notice_months"]
            totals["periods"] += int(notice)
            dates = y.get("explicit_dates") or []
            counts["dates"] += len(dates)
            date_hits = sum(
                any(
                    value == d and page in y["evidence"].get("break_dates", [])
                    for value, page in x.get("dates", [])
                )
                for d in dates
            )
            totals["explicit"] += date_hits
            expected = set(y["conditions"] or [])
            counts["conditions"] += len(expected)
            found = {
                k
                for k, page in x.get("conditions", [])
                if page in y["evidence"].get("conditions", [])
            }
            totals["conditions"] += len(expected & found)
            totals["spurious_conditions"] += len(
                {k for k, _ in x.get("conditions", [])} - (expected & found)
            )
            rows[key]["instruments"].append(
                dict(
                    party=holder,
                    notice_match=notice,
                    dates_correct=date_hits,
                    condition_hits=len(expected & found),
                )
            )
    return dict(counts=counts, totals=totals, detail=rows)


if __name__ == "__main__":
    refs = json.loads(
        (Path(__file__).resolve().parents[1] / "tests/reference4.json").read_text()
    )
    for name in sys.argv[1:]:
        report = score(json.loads(Path(name).read_text()), refs)
        print(Path(name).name, report["counts"], report["totals"])
