"""Local CPU research exercise. No external files or network calls.

Run with python experiments.py in this directory. The example uses independent
synthetic weeks, frozen model settings and a disjoint policy-training split.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch

if __package__:
    from . import generators, policy
else:
    import generators, policy


# 20 slots per weekday, from 09:00 through 13:45. Remove A from 10:30 to 11:15.
GAP = slice(6, 10)
TRAIN_WEEKS, POLICY_WEEKS, TEST_WEEKS = 160, 240, 80
SEED = 20261216
DESKS = np.array([260, 200, 100])
LIMITS = DESKS * 9 // 10


def offices(weeks, seed):
    """Generate simultaneous 15-minute counts for A, B, C. No individual data."""
    rng = np.random.default_rng(seed)
    days = weeks * 5
    weekday = np.arange(days) % 5
    t = np.arange(20)[None, :]
    busy = np.array([196, 223, 218, 208, 153])[weekday, None]
    # Demand and event timing co-vary across sites. Private shocks do not.
    common = rng.normal(0, 8, (days, 1))
    timing = rng.normal(7.5, 0.8, (days, 1))
    pulse = rng.gamma(2.0, 6.0, (days, 1))
    profile = 1.0 - 0.004 * (t - timing)**2
    bump = np.exp(-0.5 * ((t - timing) / 1.25)**2)
    sites = []
    for ratio in (1.0, 0.70, 0.34):
        mean = (busy + common + rng.normal(0, 7, (days, 1))) * profile
        event = (pulse + rng.gamma(1.5, 3, (days, 1))) * bump
        readings = ratio * (mean + event + rng.normal(0, 3, (days, 20)))
        sites.append(readings.round().clip(min=0))
    return np.stack(sites, axis=-1).astype(np.float32)


def context(data):
    """Expose only observable features. Temporal interpolation is retrospective."""
    a = data[:, :, 0].copy()
    a[:, GAP] = np.nan
    left = a[:, GAP.start - 1:GAP.start]
    right = a[:, GAP.stop:GAP.stop + 1]
    linear = left + (right - left) * np.arange(1, 5, dtype=np.float32) / 5
    neighbours = np.column_stack([a[:, 4:6], a[:, 10:12]])
    other = data[:, 5:11, 1:].reshape(len(a), -1)
    weekday = np.eye(5, dtype=np.float32)[np.arange(len(a)) % 5]
    features = np.column_stack([neighbours, other, weekday])
    return features, linear, left.repeat(4, axis=1)


def scaled(train, held):
    centre = train.mean(axis=0)
    spread = train.std(axis=0).clip(min=1e-5)
    return (train - centre) / spread, (held - centre) / spread


def ridge(x, y, held):
    """Linear residual model, multi-output ridge with a fixed L2 penalty."""
    reg = 5 * np.eye(x.shape[1])
    gram = np.einsum("ni,nj->ij", x, x, dtype=np.float64)
    cross = np.einsum("ni,nj->ij", x, y, dtype=np.float64)
    weights = np.linalg.solve(gram + reg, cross)
    return np.einsum("ni,ij->nj", held, weights)


def impute(train, held, seed):
    """Train all estimators on the same synthetic training days."""
    train_x, train_linear, _ = context(train)
    held_x, linear, carry = context(held)
    x, features = scaled(train_x, held_x)
    residuals = train[:, GAP, 0] - train_linear
    centre = residuals.mean(axis=0)
    spread = residuals.std(axis=0).clip(min=1e-5)
    y = (residuals - centre) / spread
    results = {"forward_fill": carry, "linear": linear,
               "ridge": linear + centre + spread * ridge(x, y, features)}
    for i, model in enumerate((generators.cgan, generators.ddpm)):
        torch.manual_seed(seed + i)
        samples = model(torch.from_numpy(x), torch.from_numpy(y), torch.from_numpy(features))
        # Same point estimator for the two generators. Quantiles are not calibrated.
        results[model.__name__] = linear + centre + spread * samples.median(dim=0).values.numpy()
    return {name: values.clip(0, 350).round() for name, values in results.items()}


def screening(data, reconstruction):
    """Return predicted A peak, true A peak and observed disqualifying events."""
    a = data[:, :, 0].copy()
    a[:, GAP] = np.nan
    partial = np.nanmax(a, axis=1)
    known = (partial > LIMITS[0]) | (data[:, :, 1:] > LIMITS[1:]).any(axis=(1, 2))
    a[:, GAP] = reconstruction
    return a.max(axis=1), data[:, :, 0].max(axis=1), known


def score(data, reconstruction):
    pred, true, known = screening(data, reconstruction)
    missed, alarm = policy.errors(pred, true, known)
    return dict(
        mae_people=round(float(np.abs(reconstruction - data[:, GAP, 0]).mean()), 3),
        peak_mae=round(float(np.abs(pred - true).mean()), 3),
        false_clear=int(missed.sum()), false_block=int(alarm.sum()),
    )


def run(seed=SEED):
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    train = offices(TRAIN_WEEKS, seed)
    policy_train = offices(POLICY_WEEKS, seed + 1)
    test = offices(TEST_WEEKS, seed + 2)
    held = np.concatenate([policy_train, test])
    estimates = impute(train, held, seed + 3)
    split = len(policy_train)
    actual_fail = (test > LIMITS).any(axis=(1, 2))
    # Fixed before evaluation. The policy layer does not choose a model on the test set.
    quality = {name: score(test, values[split:]) for name, values in estimates.items()}
    decisions = policy.evaluate(
        screening(policy_train, estimates["ridge"][:split]),
        screening(test, estimates["ridge"][split:]), seed + 5,
    )
    return dict(
        seed=seed, source="Synthetic only", train_weeks=TRAIN_WEEKS,
        policy_weeks=POLICY_WEEKS, test_weeks=TEST_WEEKS, test_days=len(test),
        masked_slots=len(test)*4, true_over_limit_days=int(actual_fail.sum()),
        true_within_limit_days=int((~actual_fail).sum()),
        imputation=quality, policy_input="ridge", policy=decisions,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument("--out", type=Path, help="Destination JSON, defaults to metrics.json for the main seed")
    args = parser.parse_args()
    metrics = run(args.seed)
    out = args.out or Path(__file__).with_name(
        "metrics.json" if args.seed == SEED else f"metrics_{args.seed}.json")
    report = json.dumps(metrics, indent=2, allow_nan=False)
    out.write_text(report + "\n", encoding="utf-8")
    print(report)
