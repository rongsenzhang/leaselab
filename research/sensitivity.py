"""Repeat all experiments with five seeds. No model selection or tuning."""
import argparse
import csv
from pathlib import Path
import tempfile

if __package__:
    from . import bdg2, experiments
else:
    import bdg2
    import experiments

SEEDS = (experiments.SEED, 101, 202, 303, 404)


def sweep(folder, download):
    rows = []
    for i, seed in enumerate(SEEDS):
        synthetic = experiments.run(seed)
        energy = bdg2.run(folder, download and i == 0, seed)
        # Tidy aggregates only. No raw meter values, models or site records.
        for task, report in (("occupancy", synthetic["imputation"]),
                             ("policy", synthetic["policy"]),
                             ("electricity", energy["imputation"])):
            for method, measures in report.items():
                rows.append(dict(task=task, seed=seed, method=method, **measures))
        print("Finished", seed, flush=True)
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, help="Directory with the two original BDG2 CSVs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        results = sweep(args.data or Path(tmp), args.data is None)
    destination = Path(__file__).with_name("replicates.csv")
    with destination.open("w", encoding="utf-8", newline="") as f:
        columns = list(dict.fromkeys(k for row in results for k in row))
        writer = csv.DictWriter(f, fieldnames=columns, lineterminator="\n")
        writer.writeheader()
        writer.writerows(results)
