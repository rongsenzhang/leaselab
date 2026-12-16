"""Fit and select a sparse classifier or an MLX network on CUAD keyword windows.

Model fitting and selection use training and validation respectively. Split
hygiene compares text hashes with the official test before fitting. Run
evaluate.py after export to score the selected model on the official test.
"""

import hashlib
import json
import time

import numpy as np
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    precision_recall_curve,
    precision_recall_fscore_support,
)

from corpus import ROOT, DIGEST, examples, read_archive, windows
from ranker import ALIASES, BINS, clause_score, features

SEED = 412


class Batch:
    def __init__(self, docs):
        self.docs = docs
        self.group = []
        self.x = []
        self.y = []
        self.base = []
        self.ids = []
        self.unique = set()
        self.found = set()
        for d in docs:
            start = len(self.x)
            for a, b, clip, score in windows(d["text"]):
                self.x.append(clip)
                self.base.append(score)
                self.ids.append(features(clip))
                # Each candidate is a real keyword match. Require its anchor
                # to lie inside an annotated termination-for-convenience span.
                hits = [
                    (d["hash"], i)
                    for i, (first, last) in enumerate(d["spans"])
                    if first <= a and b <= last
                ]
                self.y.append(int(bool(hits)))
                self.found.update(hits)
                self.unique.add(hashlib.sha256(clip.lower().encode()).hexdigest())
            if d["spans"]:
                self.group.append(slice(start, len(self.x)))
        self.y = np.asarray(self.y, dtype=np.uint8)
        self.base = np.asarray(self.base, dtype=np.float64)
        idx = np.asarray([i for row in self.ids for i in row], dtype=np.int32)
        ptr = np.cumsum([0] + [len(x) for x in self.ids], dtype=np.int32)
        self.X = csr_matrix(
            (np.ones(len(idx), dtype=np.float32), idx, ptr), shape=(len(self.y), BINS)
        )

    def summary(self):
        hits = int(self.y.sum())
        return dict(
            contracts=len(self.docs),
            positive_contracts=len(self.group),
            anchors=len(self.y),
            positive_anchors=hits,
            other_anchors=len(self.y) - hits,
            labelled_spans=sum(len(t["spans"]) for t in self.docs),
            spans_with_anchor=len(self.found),
            contracts_with_retrievable_answer=sum(
                bool(self.y[g].any()) for g in self.group
            ),
        )

    def metrics(self, score, threshold=None):
        ranks = []
        for group in self.group:
            order = np.argsort(-score[group], kind="stable")
            positive = np.flatnonzero(self.y[group][order])
            ranks.append(1 + int(positive[0]) if len(positive) else float("inf"))
        out = {
            "hit1": sum(r <= 1 for r in ranks),
            "hit3": sum(r <= 3 for r in ranks),
            "mrr": round(float(np.mean([1 / r for r in ranks])), 6),
            "ap": round(float(average_precision_score(self.y, score)), 6),
        }
        if threshold is not None:
            pred = score >= threshold
            p, r, f, _ = precision_recall_fscore_support(
                self.y, pred, average="binary", zero_division=0
            )
            out.update(
                threshold=round(float(threshold), 8),
                precision=round(float(p), 6),
                recall=round(float(r), 6),
                f1=round(float(f), 6),
                flagged=int(pred.sum()),
                true_positive=int(self.y[pred].sum()),
            )
        return out

    def cutoff(self, score):
        p, r, t = precision_recall_curve(self.y, score)
        f = 2 * p[:-1] * r[:-1] / np.maximum(1e-12, p[:-1] + r[:-1])
        i = int(np.argmax(f))
        # Use the exact observed threshold (no rounding in the decision).
        return float(t[i])


def quant(x):
    return np.round(np.asarray(x, dtype=np.float64), 6).tolist()


def logistic(train):
    # L2-regularised lbfgs. Positive weighting is tuned
    # rather than interpreting a balanced classifier as a calibrated probability.
    for C in (0.03, 0.15, 0.75, 3.0):
        for weight in (4, 16, 64):
            clf = LogisticRegression(
                C=C,
                solver="lbfgs",
                class_weight={0: 1, 1: weight},
                random_state=SEED,
                max_iter=500,
                tol=1e-6,
            )
            clf.fit(train.X, train.y)
            model = dict(
                type="logistic",
                bias=quant(clf.intercept_[0]),
                weights=quant(clf.coef_[0]),
            )
            yield dict(family="logistic", C=C, positive_weight=weight), model


def mlp(train):
    import mlx.core as mx
    import mlx.nn as nn
    import mlx.optimizers as optim

    if not mx.metal.is_available():
        raise RuntimeError("MLX experiment requires a Mac with Metal")
    mx.set_default_device(mx.gpu)
    # Keep one compact dense copy of the indicator features. Only keyword
    # windows from the training split enter the backward pass.
    x = mx.array(train.X.toarray())
    y = mx.array(train.y.astype(np.float32))
    mx.eval(x, y)
    for width in (16, 48):
        for weight in (4, 16):
            mx.random.seed(SEED)
            rng = np.random.default_rng(SEED)
            net = nn.Sequential(
                nn.Linear(BINS, width),
                nn.ReLU(),
                nn.Dropout(p=0.25),
                nn.Linear(width, 1),
            )
            opt = optim.AdamW(learning_rate=0.003, weight_decay=0.03)
            mx.eval(net.parameters())

            def loss(model, inputs, targets):
                z = model(inputs)[:, 0]
                bce = mx.logaddexp(z, 0.0) - z * targets
                return mx.mean(bce * (1.0 + targets * (weight - 1.0)))

            value_grad = nn.value_and_grad(net, loss)
            for epoch in range(1, 15):
                order = rng.permutation(len(train.y)).astype(np.int32)
                net.train()
                for first in range(0, len(order), 256):
                    batch = mx.array(order[first : first + 256])
                    v, grads = value_grad(net, x[batch], y[batch])
                    opt.update(net, grads)
                    mx.eval(net.parameters(), opt.state, v)
                if epoch in (4, 8, 14):
                    net.eval()
                    a, b = net.layers[0], net.layers[-1]
                    model = dict(
                        type="mlp",
                        weights=quant(a.weight.T),
                        hidden_bias=quant(a.bias),
                        out=quant(b.weight[0]),
                        bias=quant(b.bias[0]),
                    )
                    yield dict(
                        family="mlp", width=width, positive_weight=weight, epoch=epoch
                    ), model


def score_model(batch, model):
    if model["type"] == "logistic":
        z = batch.X @ np.asarray(model["weights"]) + model["bias"]
    else:
        h = np.maximum(
            0, batch.X @ np.asarray(model["weights"]) + np.asarray(model["hidden_bias"])
        )
        z = h @ np.asarray(model["out"]) + model["bias"]
    return 1 / (1 + np.exp(-np.clip(z, -40, 40)))


def export(model):
    def compact(x):
        return json.dumps(x, separators=(",", ":"), allow_nan=False)

    text = (ROOT / "inference.template.js").read_text()
    result = (
        text.replace("__BINS__", str(BINS))
        .replace("__MODEL__", compact(model))
        .replace("__ALIASES__", compact(ALIASES))
    )
    (ROOT / "ranker.js").write_text(result)


def save(name, obj):
    (ROOT / name).write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")


def run():
    started = time.monotonic()
    parts = examples(*read_archive())
    train = Batch(parts["train"])
    val = Batch(parts["validation"])
    meta = dict(
        archive_sha256=DIGEST,
        seed=SEED,
        duplicate_removed=510 - sum(len(v) for v in parts.values()),
        purged_issuer=len(parts["purged"]),
        purged_clips=len(parts["purged_clip"]),
        train=train.summary(),
        validation=val.summary(),
        unique_windows_shared_train_validation=len(train.unique & val.unique),
        validation_baseline=val.metrics(val.base, val.cutoff(val.base)),
        trials=[],
    )
    print("Input", meta, flush=True)
    best = None
    # Predeclared lexicographic criterion: first useful result in document,
    # then average precision of window scores, then the smaller model.
    for family in (logistic, mlp):
        for params, model in family(train):
            p = score_model(val, model)
            candidate = val.base + 6 * p
            metrics = val.metrics(candidate, val.cutoff(candidate))
            row = dict(
                settings=params, combined=metrics, model=val.metrics(p, val.cutoff(p))
            )
            meta["trials"].append(row)
            print(params, metrics, flush=True)
            indicator = (metrics["mrr"], metrics["ap"], -len(model.get("out", [])))
            if best is None or indicator > best[0]:
                best = indicator, params, model
    _, params, model = best
    score = score_model(val, model)
    assert np.allclose([clause_score(x, model) for x in val.x], score, atol=1e-9)
    meta["chosen"] = params
    meta["thresholds"] = dict(
        baseline=val.cutoff(val.base),
        model=val.cutoff(score),
        combined=val.cutoff(val.base + 6 * score),
    )
    export(model)
    meta["ranker_sha256"] = hashlib.sha256(
        (ROOT / "ranker.js").read_bytes()
    ).hexdigest()
    save("validation.json", meta)
    save(
        "split.json",
        {
            s: [t["hash"] for t in sorted(v, key=lambda d: d["hash"])]
            for s, v in parts.items()
        },
    )
    print(
        "Chosen",
        params,
        "elapsed",
        round(time.monotonic() - started, 2),
        "s",
        flush=True,
    )


if __name__ == "__main__":
    run()
