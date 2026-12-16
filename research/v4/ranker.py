"""Small, dependency-free ranking model for the contract search pane.

Scores are signals for ordering keyword windows, not estimates of entitlement.
The generated ranker.js is the only parameter file required by either runtime.
"""

import json
import math
import re
from functools import lru_cache
from pathlib import Path

BINS = 8192
GROUPS = {
    "party": "tenant tenants landlord landlords lessee lessees lessor lessors parties party",
    "contract": "contract contracts lease leases agreement agreements underlease",
    "terminate": "terminate terminates terminated terminating determine determines determined determining break",
    "termination": "termination determination",
    "notice": "notices notice",
    "period": "days day weeks week months month",
}

ALIASES = {word: key for key, group in GROUPS.items() for word in group.split()}


@lru_cache(maxsize=65536)
def bucket(token):
    h = 2166136261
    for ch in token:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h & (BINS - 1)


def features(clip):
    words = re.findall("[a-z]+|[0-9]+", clip[:600].lower())
    terms = ["0" if x.isdigit() else ALIASES.get(x, x) for x in words]
    ids = {bucket(t) for t in terms}
    ids.update(bucket(x + " " + y) for x, y in zip(terms, terms[1:]))
    return sorted(ids)


@lru_cache(maxsize=1)
def load():
    s = Path(__file__).with_suffix(".js").read_text(encoding="utf-8")
    return json.loads(s.partition("const MODEL = ")[2].split(";\n", 1)[0])


def clause_score(clip, model=None):
    """Model relevance for a short keyword window. Never interpret as confidence."""
    model = load() if model is None else model
    ids = features(clip)
    if model["type"] == "logistic":
        z = model["bias"] + sum(model["weights"][i] for i in ids)
    else:
        z = model["bias"]
        for j, (b, v) in enumerate(zip(model["hidden_bias"], model["out"])):
            z += v * max(0, b + sum(model["weights"][i][j] for i in ids))
    return 1 / (1 + math.exp(-max(-40, min(40, z))))


def rank_bonus(clip):
    return 6 * clause_score(clip)
