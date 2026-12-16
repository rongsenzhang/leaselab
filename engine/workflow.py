"""Connect reviewed assumptions to a corrected three-site snapshot."""

from __future__ import annotations

import csv
from datetime import datetime, timedelta, timezone
from pathlib import Path

from engine.reader import digest
from planning.pareto import evaluate

FEED = Path(__file__).resolve().parents[1] / "planning" / "occupancy_15m.csv"
START = datetime(2026, 12, 15, 10, 30, tzinfo=timezone.utc)


def snapshot(revision=2, feed=FEED):
    if type(revision) is not int or revision not in (1, 2):
        raise ValueError("Use 1 for the first snapshot or 2 for the correction.")
    cutoff = START + timedelta(minutes=65 if revision == 1 else 75)
    slots = [START + timedelta(minutes=15 * i) for i in range(5)]
    observed = {(slot, site): {} for slot in slots for site in "ABC"}
    with open(feed, encoding="utf8") as f:
        for row in csv.DictReader(f):
            received = datetime.fromisoformat(row["received_utc"])
            slot = datetime.fromisoformat(row["slot_utc"])
            if received.tzinfo is None or slot.tzinfo is None or received < slot:
                raise ValueError("Invalid sensor timestamp")
            if received > cutoff:
                continue
            key = (slot, row["site"])
            count = int(row["people"])
            if (
                count < 0
                or key not in observed
                or observed[key].setdefault(received, count) != count
            ):
                raise ValueError("Unexpected or conflicting observation")
    if not all(observed.values()):
        raise ValueError("Incomplete snapshot. Check sensor coverage.")
    return [
        dict(
            slot_utc=t.isoformat(),
            **{site: observed[t, site][max(observed[t, site])] for site in "ABC"},
        )
        for t in slots
    ]


def compare(
    source,
    result,
    *,
    revision=2,
    horizon=3,
    simulation=False,
    mapped_hash=None,
    assumed_fee=None,
    note="",
):
    """Only explicit scenario inputs may enter. No LLM value is auto-imported.

    Bind the review to the source bytes. A fee of zero is different from a
    missing fee. Even a dated, signed-off scenario cannot issue a notice.
    """
    raw = source if isinstance(source, bytes) else Path(source).read_bytes()
    current = digest(raw)
    if current != result["sha256"]:
        raise ValueError("This result belongs to a different document.")
    if type(simulation) is not bool:
        raise ValueError("Choose a simulation state explicitly.")
    if simulation and (
        current != mapped_hash or not isinstance(note, str) or not note.strip()
    ):
        raise ValueError(
            "Bind the hypothetical assumption to this document and explain it."
        )
    series = snapshot(revision)
    # All three site maxima in the demo occur together. Reject a changed data
    # feed with asynchronous maxima rather than sum unrelated readings.
    peaks = {s: max(row[s] for row in series) for s in "ABC"}
    if not any(all(row[s] == peaks[s] for s in peaks) for row in series):
        raise ValueError("Evaluate asynchronous site peaks separately.")
    table = evaluate(
        peaks["A"],
        assumed_fee,
        horizon,
        simulation,
        peak_b=peaks["B"],
        peak_c=peaks["C"],
    )
    return dict(
        source_sha256=current,
        source_pages=result["pages"],
        review="required",
        mode="hypothetical" if simulation else "hold",
        note=note,
        snapshot=revision,
        **table,
    )
