"""Public source, tightly scoped example assumption and notebook display helpers."""

from __future__ import annotations

from pathlib import Path
import re

from engine.reader import digest, highlight

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / "private" / "SmartKem_2025_10Q.pdf"
URL = (
    "https://ir.smartkem.com/sec-filings/all-sec-filings/content/"
    "0001558370-25-011221/0001558370-25-011221.pdf"
)
SHA256 = "cc5d8810dcc0d8a56db50f0dd1e5e7ae85173a930963b90d0b285722eef4397a"
SAMPLE_FEE = 105_188.50


def source_file(path=SAMPLE):
    """Download only the named public sample, only if absent. Never upload input."""
    path = Path(path).expanduser().absolute()
    if path != SAMPLE:
        if not path.is_file():
            raise FileNotFoundError(
                "Choose an existing local PDF and check its page range."
            )
        return path
    if not path.exists():
        import requests

        response = requests.get(URL, timeout=(10, 60))
        response.raise_for_status()
        data = response.content
        if digest(data) != SHA256:
            raise ValueError("Unexpected issuer download. Check the filing before use.")
        path.parent.mkdir(exist_ok=True, mode=0o700)
        with path.open("xb") as output:
            output.write(data)
    if digest(path.read_bytes()) != SHA256:
        raise ValueError(
            "The saved sample differs from the issuer filing. Inspect it under a new filename."
        )
    return path


def scenario_inputs(
    path, result, *, use_example=False, note="", assumed_fee=None, mapped_hash=None
):
    """Return explicit compare() arguments or a hold reason. Never infer consent."""
    current = digest(Path(path).read_bytes())
    if result["sha256"] != current:
        return None, "The PDF changed. Run the extraction again."
    # An incomplete manual entry must never silently fall back to the sample.
    if note or assumed_fee is not None or mapped_hash is not None:
        if (
            not isinstance(note, str)
            or not note.strip()
            or assumed_fee is None
            or mapped_hash != current
        ):
            return (
                None,
                "Supply a review note, an explicit fee and the matching SHA-256.",
            )
        return (
            dict(
                simulation=True,
                note=note.strip(),
                mapped_hash=mapped_hash,
                assumed_fee=assumed_fee,
            ),
            "Manual simulation inputs",
        )
    if not use_example or current != SHA256 or result["pages"] != [27, 80]:
        return (
            None,
            "No example applies to these bytes and pages. Enter a separate review.",
        )
    if result["values"].get("payment") == SAMPLE_FEE:
        for i, hit in enumerate(result["hits"]["payment"]):
            if (
                hit.get("value") == SAMPLE_FEE
                and hit["page"] == 57
                and re.search(r"£\s*105,188\.50(?!\d)", hit["quote"])
            ):
                highlight(path, result, "payment", i)  # Recheck the exact PDF location.
                return (
                    dict(
                        simulation=True,
                        mapped_hash=SHA256,
                        assumed_fee=SAMPLE_FEE,
                        note="Worked example only. Assume timely service and all exit conditions "
                        "for a hypothetical move. Use the amount on PDF p. 57 once, excluding VAT.",
                    ),
                    "Preset for the verified 2025 exhibit",
                )
    return (
        None,
        "The example requires a matching payment candidate and source location.",
    )


def money(value):
    return "—" if value is None else f"{'-' if value < 0 else ''}£{abs(value):,.2f}"


def option(case, desks):
    return next(row for row in case["rows"] if row["capacity_a"] == desks)


def layout_table(case):
    """Show the operational constraint beside each cost comparison."""
    import pandas as pd

    return pd.DataFrame(
        [
            {
                "A desks": r["capacity_a"],
                "A limit": r["limit_a"],
                "A margin": r["margin"],
                "Decision": r["status"].replace("_", " "),
                "Beaten by": ", ".join(map(str, r["dominated_by"])) or "—",
                "Annual kWh": f'{r["annual_electricity_kwh"]:,}',
                "Total at A": money(r["cost_gbp"]) if r["feasible"] else "—",
                "Saving vs stay": money(r["saving_gbp"]) if r["feasible"] else "—",
            }
            for r in sorted(case["rows"], key=lambda x: x["capacity_a"])
        ]
    ).set_index("A desks")


def correction_plot(before, after, limit):
    """Plot the two versions of the same five synthetic observation times."""
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(8.6, 2.8), layout="constrained")
    times = [r["slot_utc"][11:16] for r in after]
    for series, colour, style, label in (
        (before, "#9a4922", "--", "Available at 11:35"),
        (after, "#086956", "-", "Available at 11:45"),
    ):
        values = [r["A"] for r in series]
        ax.plot(times, values, style, marker="o", color=colour, label=label, lw=2)
        i = values.index(max(values))
        ax.annotate(
            str(values[i]),
            (i, values[i]),
            color=colour,
            weight="bold",
            xytext=(0, 10 if series is after else -17),
            textcoords="offset points",
            ha="center",
        )
    ax.axhline(limit, color="#394860", ls=":", label=f"260 desks · limit {limit}")
    ax.set(ylabel="People at A", xlabel="Observation time (UTC)", ylim=(180, 245))
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(loc="lower center", ncols=3, frameon=False, fontsize=9)
    return fig
