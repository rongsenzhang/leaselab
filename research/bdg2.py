"""Independent energy experiment using public BDG2 electricity data only.

Source: Miller et al. (2020), doi:10.1038/s41597-020-00712-x.
Repository and licence: github.com/buds-lab/building-data-genome-project-2
Only aggregate performance metrics are written. No client data or desk counts.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import subprocess
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import torch

if __package__:
    from . import experiments as exp
else:
    import experiments as exp

BASE = "https://media.githubusercontent.com/media/buds-lab/building-data-genome-project-2/master/data/"
FILES = {
    "metadata/metadata.csv": "992d0b29f24f96ad4332bc4dbb534b7bdd7dd2689aad093f94e93068ecddca02",
    "meters/raw/electricity.csv": "039d909d8981e2d69eaeb366144e6ab7e84fa5e7e216aee42bddd95384a66418",
}


def read_data(folder, download=False):
    for suffix, digest in FILES.items():
        path = folder / Path(suffix).name
        if download:
            subprocess.run(["curl", "--fail", "--silent", "--show-error", "--location",
                            "--retry", "2", "--max-time", "180", BASE + suffix,
                            "-o", str(path)], check=True)
        with path.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != digest:
                raise ValueError(f"Unexpected BDG2 file version for {suffix}")
    with (folder / "metadata.csv").open() as f:
        names = sorted(row["building_id"] for row in csv.DictReader(f)
                       if row["site_id"] == "Robin" and row["primaryspaceusage"] == "Office"
                       and row["electricity"] == "Yes")
    data = {}
    with (folder / "electricity.csv").open() as f:
        reader = csv.reader(f)
        header = next(reader)
        cols = [header.index(name) for name in names]
        for row in reader:
            t = datetime.fromisoformat(row[0])
            if t.weekday() == 1 and 9 <= t.hour <= 13:
                if t in data:
                    raise ValueError("Repeated timestamp")
                data[t] = [float(row[i] or "nan") for i in cols]
    return data, len(names)


def windows(data, n_buildings):
    """Simulate independent outages. Earlier weeks have been restored.

    At 10:00, available features are the 09:00 reading and four hourly
    observations for each of the preceding four Tuesdays.
    """
    train, test = [], []
    for t in sorted(data):
        if t.hour != 10:
            continue
        hours = [t + timedelta(hours=h) for h in range(4)]
        past = [t - timedelta(hours=1)] + [
            h - timedelta(weeks=w) for w in range(1, 5) for h in hours
        ]
        inputs = np.array([data.get(t0, [np.nan]*n_buildings) for t0 in past]).T
        target = np.array([data.get(t0, [np.nan]*n_buildings) for t0 in hours]).T
        # Require common coverage for both inputs and scoring.
        for building, (x, y) in enumerate(zip(inputs, target)):
            values = np.r_[x, y]
            if not np.isfinite(values).all() or (values < 0).any():
                continue
            (train if t.year == 2016 else test).append((building, x, y))
    return train, test


def predict(train, test, seed):
    """Fit on 2016 only. Normalise each site by its training mean."""
    ids, inputs, target = map(np.array, zip(*train))
    test_ids, held = map(np.array, zip(*[(i, x) for i, x, _ in test]))
    scale = {i: max(1., target[ids == i].mean()) for i in np.unique(ids)}
    train_scale = np.array([scale[i] for i in ids])[:, None]
    test_scale = np.array([scale[i] for i in test_ids])[:, None]
    x, features = exp.scaled(inputs / train_scale, held / test_scale)
    seasonal = np.median(held[:, 1:].reshape(-1, 4, 4), axis=1)
    baseline = np.median(inputs[:, 1:].reshape(-1, 4, 4), axis=1)
    residuals = (target - baseline) / train_scale
    centre = residuals.mean(axis=0)
    spread = residuals.std(axis=0).clip(min=1e-5)
    y = (residuals - centre) / spread

    predictions = {
        "forward_fill": held[:, :1].repeat(4, axis=1),
        "last_week": held[:, 1:5],
        "median_4_weeks": seasonal,
        "ridge": seasonal + test_scale * (centre + spread * exp.ridge(x, y, features)),
    }
    tensors = [torch.as_tensor(a, dtype=torch.float32) for a in (x, y, features)]
    for i, model in enumerate((exp.generators.cgan, exp.generators.ddpm)):
        torch.manual_seed(seed + i)
        samples = model(*tensors)
        estimate = samples.median(dim=0).values.numpy()
        predictions[model.__name__] = seasonal + test_scale * (centre + spread * estimate)
    return {name: value.clip(min=0) for name, value in predictions.items()}


def score(target, pred):
    peak, forecast = target.max(axis=1), pred.max(axis=1)
    misses = int((forecast < 0.90 * peak).sum())
    return dict(hourly_mae=round(float(np.abs(target - pred).mean()), 3),
        peak_mae=round(float(np.abs(peak - forecast).mean()), 3),
        peak_misses=misses, peak_miss_pct=round(100 * misses / len(target), 2))


def run(folder, download=False, seed=exp.SEED):
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    data, n = read_data(folder, download)
    train, test = windows(data, n)
    estimates = predict(train, test, seed)
    target = np.array([y for i, x, y in test])
    return dict(
        seed=seed, source="BDG2 Robin office electricity", train_year=2016, test_year=2017,
        candidate_buildings=n, train_windows=len(train), test_windows=len(test),
        test_buildings=len({i for i, _, _ in test}), test_hours=target.size,
        unit="raw hourly electricity reading", outage="Tuesday 10:00-13:59",
        imputation={name: score(target, pred) for name, pred in estimates.items()},
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--data", type=Path, help="Directory with original BDG2 metadata.csv and electricity.csv")
    cli.add_argument("--seed", type=int, default=exp.SEED)
    cli.add_argument("--out", type=Path, help="Output JSON")
    args = cli.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        metrics = run(args.data or Path(temp), download=args.data is None, seed=args.seed)
    out = args.out or Path(__file__).with_name(
        "bdg2_metrics.json" if args.seed == exp.SEED else f"bdg2_metrics_{args.seed}.json")
    report = json.dumps(metrics, indent=2, allow_nan=False)
    out.write_text(report + "\n", encoding="utf-8")
    print(report)
