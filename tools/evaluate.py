"""Recheck the current reader on the four published audit exhibits.

Run as python -m tools.evaluate [--download] [--whole]. Downloads are opt-in
and digest-checked. The frozen labels are used only after generation. This is
a regression test because the release has already seen all four examples.
"""

import argparse
import json
from pathlib import Path

from engine.reader import analyse, digest, highlight
from engine.workflow import compare

ROOT = Path(__file__).resolve().parents[1]
CASES = ROOT / "tests" / "exhibits.json"


def obtain(folder, name, case, download):
    path = folder / (name + ".pdf")
    if not path.exists() and download:
        import requests

        response = requests.get(case["url"], timeout=(10, 135))
        response.raise_for_status()
        if digest(response.content) != case["sha256"]:
            raise ValueError(
                f"{name} has changed on the publisher site. Check the instrument."
            )
        folder.mkdir(mode=0o700, parents=True, exist_ok=True)
        with path.open("xb") as f:
            f.write(response.content)
    if not path.is_file():
        raise FileNotFoundError(
            f"Missing {path}. Supply the public file or use --download."
        )
    if digest(path.read_bytes()) != case["sha256"]:
        raise ValueError(f"{name} hash differs from the audit. Refuse to grade it.")
    return path


def score(path, result, expected):
    outcome = {}
    for field, (value, page) in expected.items():
        correct = False
        if result["values"].get(field) == value:
            for i, hit in enumerate(result["hits"][field]):
                if hit["page"] == page and hit.get("value") == value:
                    png = highlight(path, result, field, i)
                    correct = png.startswith(b"\x89PNG")
                    break
        outcome[field] = correct
    extra = sorted(set(result["values"]) - set(expected))
    return {"matches": outcome, "unexpected_scalar_fields": extra}


def run(folder, download=False, whole=False):
    report = {}
    for name, case in json.loads(CASES.read_text()).items():
        path = obtain(folder, name, case, download)
        result = analyse(path, *([] if whole else case["pages"]))
        default = compare(path, result)
        if any(r["feasible"] for r in default["rows"] if r["capacity_a"] != 350):
            raise RuntimeError("Unreviewed source allowed a move")
        item = dict(
            pages=result["pages"],
            values=result["values"],
            omitted_windows=result["omitted"],
            default_mode=default["mode"],
            rejected_quotes=len(result["rejected"]),
        )
        if not whole:
            item.update(score(path, result, case["expected"]))
        report[name] = item
        print(name, json.dumps(item), flush=True)
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "--download", action="store_true", help="Retrieve missing public exhibits."
    )
    cli.add_argument(
        "--whole", action="store_true", help="Diagnose scope without scoring."
    )
    cli.add_argument("--folder", type=Path, default=ROOT / "private" / "challenge")
    args = cli.parse_args()
    report = run(args.folder, args.download, args.whole)
    if not args.whole and any(
        not all(item["matches"].values()) or item["unexpected_scalar_fields"]
        for item in report.values()
    ):
        raise SystemExit("Inspect differences from the retest labels.")
