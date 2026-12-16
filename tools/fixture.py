"""Produce a wholly fictional lease and a replayable, hash-bound local run."""

import json
from pathlib import Path

import pymupdf as pdf
from engine.reader import analyse

ROOT = Path(__file__).resolve().parents[1] / "docs"
INK = (0.065, 0.22, 0.17)
PALE = (0.93, 0.96, 0.90)
GREEN = (0.21, 0.42, 0.33)


def make(replacements=()):
    with pdf.open() as doc:
        for i, (title, lines) in enumerate(
            [
                (
                    "Office lease particulars",
                    [
                        (
                            "01    The premises",
                            "The landlord is Harbour Yard Estates Ltd. The tenant is Willow Studio Ltd.\nThe premises are the second floor of Studio House, Example Lane.",
                        ),
                        (
                            "02    Defined dates",
                            "The Term starts on 1 April 2025 and expires on 31 March 2031.\nBreak Date: 31 March 2028.",
                        ),
                        (
                            "03    Rent and security",
                            "Annual rent is £420,000. The security deposit is £35,000.\nThe deposit is held separately from rent.",
                        ),
                        (
                            "04    Reading this example",
                            "All names, terms and amounts are invented to test the software.\nThe conditions of early termination appear on the following page.",
                        ),
                    ],
                ),
                (
                    "Early termination",
                    [
                        (
                            "05    Tenant option",
                            "The Tenant may terminate this lease on the Break Date by giving the\nLandlord at least nine months' written notice.",
                        ),
                        (
                            "06    Conditions",
                            "The Tenant must give vacant possession of the premises and pay all\noutstanding rent by the Break Date.",
                        ),
                        (
                            "07    One-off sum",
                            "The break payment is £82,500 excluding VAT. The Tenant must pay this\namount to the Landlord by the Break Date.",
                        ),
                        (
                            "08    Notices",
                            "Notices must be delivered by hand to the recipient's registered office.\nThis example does not record service or payment.",
                        ),
                    ],
                ),
            ]
        ):
            page = doc.new_page(width=595, height=800)

            def label(x, y, t, size=12, font="helv", col=INK):
                for before, after in replacements:
                    t = t.replace(before, after)
                page.insert_text(
                    (x, y), t, fontsize=size, fontname=font, color=col, lineheight=1.6
                )

            page.draw_rect((42, 38, 553, 76), fill=INK, color=None)
            label(56, 62, "LEASELAB     /     FICTIONAL EXAMPLE", 10, "hebo", (1, 1, 1))
            label(491, 62, f"0{i+1} / 02", 10, "hebo", (1, 1, 1))
            label(48, 144, title, 32, "tiro")
            for j, (sub, para) in enumerate(lines):
                y = 202 + j * 118
                page.draw_line(
                    (48, y - 23), (547, y - 23), color=(0.79, 0.84, 0.80), width=0.6
                )
                label(48, y, sub, 12, "hebo", GREEN)
                label(48, y + 32, para, 13)
            page.draw_rect((44, 679, 551, 740), fill=PALE, color=None)
            label(60, 703, "TRAINING COPY     /     NO LEGAL EFFECT", 10, "hebo")
            label(
                60,
                723,
                "Unsigned software test fixture. Do not use as a lease or legal template.",
                11,
            )
        data = doc.tobytes(deflate=True, no_new_id=True, garbage=4)
    return data


if __name__ == "__main__":
    raw = make()
    result = analyse(raw)
    print(result["sha256"], result["values"])
    result.pop("raw_response")
    (ROOT / "example.pdf").write_bytes(raw)
    (ROOT / "example.json").write_text(json.dumps(result, indent=2) + "\n")
