"""Optional offline OCR for sparse English pages on Apple silicon.

Run from LeaseLabV2 with the notebook environment. Existing files are never
overwritten. A derived file is a search aid, not a verified transcript.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import platform
from pathlib import Path
import subprocess
import tempfile
import unicodedata

import pymupdf as pdf


def _digest(raw):
    return hashlib.sha256(raw).hexdigest()


def _recognise(page, work):
    binary = work / "vision"
    if not binary.exists():
        script = Path(__file__).resolve().with_name("vision_ocr.swift")
        subprocess.run(["xcrun", "swiftc", str(script), "-o", str(binary)],
                       check=True, timeout=180)
    # Only image bytes enter the Vision subprocess, through a local pipe.
    if page.rect.width * page.rect.height * 9 > 40_000_000:
        raise ValueError("Page exceeds 40 MP at 216 dpi. Review this page manually.")
    image = page.get_pixmap(dpi=216, alpha=False, annots=False).tobytes("png")
    result = subprocess.run([str(binary)], input=image, stdout=subprocess.PIPE,
                            timeout=120, check=True)
    return json.loads(result.stdout)


def _layer(page, rows):
    """Fit each invisible line to its Vision box in upright PDF coordinates."""
    font = pdf.Font(fontname="helv")
    label = "LeaseOCR"
    names = {f[4] for f in page.get_fonts()}
    while label in names:
        label += "X"
    native = [(pdf.Rect(w[:4]), w[4]) for w in page.get_text("words")]
    metadata = []
    if rows:
        page.insert_font(fontname=label, fontbuffer=font.buffer)
    for row in rows:
        x0, y0, x1, y1 = row["box"]
        w, h = page.rect.width, page.rect.height
        box = pdf.Rect(x0*w, y0*h, x1*w, y1*h) & page.rect
        text = " ".join(row["text"].split())
        flags = []
        if any(ord(c) > 127 and c.isalpha() and "LATIN" not in unicodedata.name(c, "")
               for c in text):
            flags.append("non-Latin letter")
        if any(not font.has_glyph(ord(c)) for c in text):
            flags.append("unsupported glyph replaced by ?")
            text = "".join(c if font.has_glyph(ord(c)) else "?" for c in text)
        info = dict(box_pt=[round(v, 3) for v in box], confidence=round(row["score"], 5),
                    text_sha256=_digest(text.encode()), flags=flags, inserted=False)
        metadata.append(info)
        if box.is_empty or not text:
            flags.append("empty line")
            continue
        # Existing page numbers and short native headers must not be duplicated.
        words = " ".join(word for rect, word in native if rect.intersects(box))
        if words and text.casefold() == words.casefold():
            flags.append("already present as native text")
            continue
        size = box.height / (font.ascender - font.descender)
        point = pdf.Point(box.x0, box.y0 + font.ascender * size)
        scale = box.width / font.text_length(text, fontsize=size)
        lines = page.insert_text(point, text, fontname=label, fontsize=size,
                                 render_mode=3, morph=(point, pdf.Matrix(scale, 1)))
        if lines != 1:
            raise ValueError(f"Could not place OCR line on page {page.number + 1}")
        info["inserted"] = True
    return metadata


def ocr_pdf(source, destination, *, start=1, end=None, min_chars=60):
    """Keep all source pages, add OCR only within an inclusive one-based range.

    Return the audit dictionary also written beside the derived PDF. Text
    offsets and result highlights must be computed from the derived PDF bytes.
    """
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        raise RuntimeError("Use an Apple silicon Mac with Xcode Command Line Tools.")
    src, dest = Path(source), Path(destination)
    audit = dest.with_suffix(".ocr.json")
    if src.suffix.lower() != ".pdf" or dest.suffix.lower() != ".pdf":
        raise ValueError("Choose separate input and output PDF files.")
    if dest.exists() or audit.exists() or src.resolve() == dest.resolve():
        raise FileExistsError("Choose a new output filename for both the PDF and OCR report.")
    raw = src.read_bytes()
    report = dict(source_sha256=_digest(raw), engine="Apple Vision", system=platform.mac_ver()[0],
                  language="en-US", min_chars=min_chars, dpi=216, review_required=True,
                  ocr_pages=[], pages=[])
    with tempfile.TemporaryDirectory() as tmp, pdf.open(stream=raw, filetype="pdf") as doc:
        if doc.needs_pass:
            raise ValueError("This utility does not process locked PDFs.")
        last = len(doc) if end is None else end
        if (any(type(k) is not int for k in (start, last, min_chars))
                or not 1 <= start <= last <= len(doc) or min_chars < 1):
            raise ValueError("Check the one-based page range and positive text threshold.")
        report.update(page_count=len(doc), selected_range=[start, last])
        for n, page in enumerate(doc, 1):
            text = " ".join(unicodedata.normalize("NFKC", page.get_text()).split())
            record = dict(source_page=n, output_page=n, source_rotation=page.rotation,
                          source_chars=len(text), status="native", lines=[])
            report["pages"].append(record)
            if not start <= n <= last:
                record["status"] = "outside_range"
            elif len(text) < min_chars:
                if page.rotation:
                    page.remove_rotation()
                rows = _recognise(page, Path(tmp))
                lines = _layer(page, rows)
                record["lines"] = lines
                inserted = [r["confidence"] for r in lines if r["inserted"]]
                record["min_confidence"] = min(inserted, default=None)
                record["status"] = "ocr_review" if inserted else "no_new_text_review"
                report["ocr_pages"].append(n)
            record["output_rotation"] = page.rotation
        derived = doc.tobytes(garbage=3, deflate=True) if report["ocr_pages"] else raw
    with pdf.open(stream=derived, filetype="pdf") as check:
        if len(check) != report["page_count"]:
            raise ValueError("Page count changed during OCR")
        for n in report["ocr_pages"]:
            record = report["pages"][n-1]
            record["output_chars"] = len(" ".join(check[n-1].get_text().split()))
            if record["status"] == "ocr_review" and not record["output_chars"]:
                raise ValueError(f"Empty searchable text on page {n}")
    report["output_sha256"] = _digest(derived)
    with dest.open("xb") as f:
        f.write(derived)
    with audit.open("x", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--start", type=int, default=1)
    parser.add_argument("--end", type=int)
    parser.add_argument("--min-chars", type=int, default=60)
    args = parser.parse_args()
    result = ocr_pdf(**vars(args))
    print("OCR attempted on pages", result["ocr_pages"])
    print("Review required. Check every material field against the original page image.")
