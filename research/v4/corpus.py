"""Verify CUAD, isolate documents, then build keyword-centred retrieval examples."""

import hashlib
import json
import os
import re
import subprocess
import zipfile
from collections import defaultdict
from pathlib import Path

SOURCE = "https://raw.githubusercontent.com/TheAtticusProject/cuad/main/data.zip"
DIGEST = "f8161d18bea4e9c05e78fa6dda61c19c846fb8087ea969c172753bc2f45b999a"
ROOT = Path(__file__).resolve().parent
CACHE = Path(
    os.environ.get("LEASELAB_CUAD_CACHE", Path.home() / ".cache/qmul-leaselab/v4/train")
)
TARGET = "__Termination For Convenience"
TERM = re.compile(
    r"\b(?:break(?:[- ](?:date|clause|right|option|notice|premium|payment|fee)s?)?|(?:early )?terminat(?:ion|e|es|ed|ing)|determin(?:e|es|ed|ing|ation)|earl(?:y|ier) end)\b",
    re.I | re.ASCII,
)
RULES = (
    (1, r"\b(?:tenant|landlord|lease)\b"),
    (
        5,
        r"\b(?:may|option|right|entitled)\b.{0,42}\b(?:end|terminate|determine|break)\b",
    ),
    (4, r"\bnotice\b"),
    (7, r"\bbreak date\b.{0,25}\b(?:19|20)\d\d\b"),
)
RULES = tuple((i, re.compile(p, re.I | re.ASCII)) for i, p in RULES)
UNITS = re.compile(r"\b(?:months?|weeks?|days?)\b", re.I | re.ASCII)


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def read_archive():
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / "data.zip"
    if not f.exists():
        tmp = f.with_suffix(".part")
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", SOURCE, "-o", str(tmp)], check=True
        )
        if sha256(tmp.read_bytes()) != DIGEST:
            raise ValueError("Unrecognised CUAD archive")
        tmp.replace(f)
    if sha256(f.read_bytes()) != DIGEST:
        raise ValueError("Unrecognised CUAD archive")
    with zipfile.ZipFile(f) as archive:
        data = json.load(archive.open("CUADv1.json"))["data"]
        official = {t["title"] for t in json.load(archive.open("test.json"))["data"]}
    if len(data) != 510 or len(official) != 102:
        raise ValueError("Unexpected split")
    return data, official


def examples(data, official):
    # The official test stays intact. Remove duplicate training texts, group
    # issuer prefixes, then purge train-side issuers overlapping the test set.
    groups = {}
    docs = {}
    for row in sorted(data, key=lambda r: (r["title"] not in official, r["title"])):
        title = row["title"]
        issuer = re.sub("[^a-z0-9]", "", title.split("_")[0].lower())
        (p,) = row["paragraphs"]
        ctx = p["context"]
        digest = sha256(ctx.encode())
        (qa,) = [q for q in p["qas"] if q["id"].endswith(TARGET)]
        spans = []
        for a in qa["answers"]:
            start = a["answer_start"]
            end = start + len(a["text"])
            if ctx[start:end] != a["text"]:
                raise ValueError("Annotation offset mismatch")
            spans.append((start, end))
        if digest in docs:
            if title in official:
                raise ValueError("Unexpected duplicate in official test")
            continue
        # Group aliases from exact text matches after normalising formatting.
        norm = sha256(re.sub("[^a-z]", "", ctx.lower()).encode())
        docs[digest] = {
            "issuer": issuer,
            "norm": norm,
            "official": title in official,
            "spans": spans,
            "text": ctx,
        }
    # Components formed by exact normalised text or issuer (not full family matching).
    for k, d in docs.items():
        keep = {k}
        for key in ("org:" + d["issuer"], "text:" + d["norm"]):
            keep |= groups.get(key, set())
        for doc in keep:
            groups["org:" + docs[doc]["issuer"]] = keep
            groups["text:" + docs[doc]["norm"]] = keep
    out = defaultdict(list)
    for k, d in docs.items():
        group = groups["org:" + d["issuer"]]
        if d["official"]:
            part = "test"
        elif any(docs[x]["official"] for x in group):
            part = "purged"
        else:
            part = "validation" if int(min(group)[:8], 16) % 5 == 0 else "train"
        d["hash"] = k
        out[part].append(d)
    # Cross-split exact boilerplate can survive issuer grouping. Remove
    # the WHOLE lower-priority contract, keeping all official test contracts.
    seen = set()
    for split in ("test", "validation", "train"):
        kept = []
        pool = set()
        for d in out[split]:
            clips = {sha256(x.lower().encode()) for a, b, x, s in windows(d["text"])}
            if clips & seen:
                out["purged_clip"].append(d)
            else:
                kept.append(d)
                pool |= clips
        out[split] = kept
        seen |= pool
    for key in ("issuer", "hash", "norm"):
        seq = [set(t[key] for t in out[s]) for s in ("train", "validation", "test")]
        if any(x & y for i, x in enumerate(seq) for y in seq[i + 1 :]):
            raise ValueError("Split overlap")
    return out


def windows(ctx):
    # Preserve original character offsets for ground truth. One replacement
    # per space keeps CUAD offsets valid, even across line breaks.
    ctx = re.sub(r"\s", " ", ctx)
    for m in TERM.finditer(ctx):
        term = m.group().lower()
        a, b = m.span()
        left = ctx[max(0, a - 112) : a]
        right = ctx[b : b + 208]
        if a > 112:
            left = re.sub(r"^\S+", "", left)
        if b + 208 < len(ctx):
            right = re.sub(r"\S+$", "", right)
        clip = (left + m.group() + right).strip()
        score = (
            8 if term.startswith("break") else 0 if term.startswith("determin") else 2
        )
        score += sum(
            i for i, r in RULES if r.search(clip) and (i != 4 or UNITS.search(clip))
        )
        yield a, b, clip, score
