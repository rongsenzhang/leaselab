"""Two wholly invented instruments for browser-only testing. No saved answers."""

from pathlib import Path
import pymupdf as pdf

from tools.fixture import make


# Copy the first fixture, replacing text before re-creating the second PDF.
# Do not cover up visible words with rectangles or leave duplicate text layers.
def packet():
    records = [
        ("Willow Studio", "Juniper Works"),
        ("Harbour Yard Estates", "Bridge Row Estates"),
        ("second floor", "third floor"),
        ("Studio House", "Orchard Court"),
        ("Example Lane", "Market Square"),
        ("2025", "2026"),
        ("2031", "2032"),
        ("2028", "2029"),
        ("£420,000", "£500,000"),
        ("£35,000", "£41,000"),
        ("£82,500", "£285,000"),
        ("nine months", "six months"),
    ]
    with pdf.open() as out:
        for edits in ((), records):
            with pdf.open(stream=make(edits), filetype="pdf") as copy:
                out.insert_pdf(copy)
        return out.tobytes(deflate=True, no_new_id=True, garbage=4)


if __name__ == "__main__":
    Path("docs/pair.pdf").write_bytes(packet())
