"""Fit a small page ranker with grouped development validation and export it."""

import json, sys
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression

rows = json.loads(Path(sys.argv[1]).read_text())
groups, docs, pg, ys, x = map(np.asarray, zip(*rows))


def model(mask, c):
    return LogisticRegression(alpha=1 / c, class_weight="balanced", max_iter=500).fit(
        x[mask], ys[mask]
    )


def recall(score):
    counts = []
    for d in set(docs):
        idx = np.where(docs == d)[0]
        ranked = idx[np.argsort(-score[idx], kind="stable")]
        counts.append([ys[ranked[:k]].sum() for k in (1, 3, 6)])
    return np.sum(counts, axis=0).tolist()


v = {}
for c in (0.01, 0.1, 1, 10):
    pred = np.zeros(len(rows))
    for g in sorted(set(groups)):
        ix = groups == g
        pred[ix] = model(~ix, c).decision_function(x[ix])
    v[c] = recall(pred)
best = max(v, key=lambda c: (v[c][2], v[c][1], v[c][0], -c))
fit = model(ys >= 0, best)
summary = dict(
    pages=len(ys),
    files=len(set(docs)),
    groups=len(set(groups)),
    positive=int(ys.sum()),
    baseline=recall(x[:, 0] + x[:, 1] + x[:, 2]),
    grouped_recall_counts=v,
    selected=best,
)
print(summary)
Path("research/v5/fit.json").write_text(json.dumps(summary, indent=2) + "\n")
Path("docs/pageweights.js").write_text(
    "// Frozen UK development page ranker. See research/v5/train.py.\nexport const weights = "
    + json.dumps(fit.coef_[0].round(8).tolist())
    + ";\n"
)
