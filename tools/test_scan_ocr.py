"""Offline smoke tests. All scans are created in temporary storage."""
import hashlib
import json
import platform
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pymupdf as pdf

if __package__:
    from . import scan_ocr
else:
    import scan_ocr


def fixture(path):
    with pdf.open() as source, pdf.open() as d:
        page = source.new_page()
        for i, line in enumerate([
            "LEASE TEST",
            "The tenant may terminate the lease on 16 April 2027.",
            "Notice must be given at least six months in advance.",
            "The break payment is £105,188.50 excluding VAT.",
        ]):
            page.insert_text((35, 100+i*34), line, fontsize=15)
        image = page.get_pixmap(dpi=216).tobytes("png")
        native = d.new_page()
        native.insert_text((36, 100), "Native text is long enough to avoid additional optical recognition.", fontsize=12)
        for _ in range(2):
            scanned = d.new_page()
            scanned.insert_image(scanned.rect, stream=image)
        d.new_page()
        d.save(path)


@unittest.skipUnless(platform.system() == "Darwin" and platform.machine() == "arm64",
                     "Apple silicon required")
class OCRTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.original = Path(work.name) / "original.pdf"
        self.output = Path(work.name) / "derived.pdf"
        fixture(self.original)

    def test_real_vision_searchable_layer_and_provenance(self):
        raw = self.original.read_bytes()
        audit = scan_ocr.ocr_pdf(self.original, self.output, start=1, end=2)
        self.assertEqual(raw, self.original.read_bytes())
        self.assertEqual(audit["source_sha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(audit["output_sha256"], hashlib.sha256(self.output.read_bytes()).hexdigest())
        self.assertEqual(audit, json.loads(self.output.with_suffix(".ocr.json").read_text()))
        self.assertEqual(audit["ocr_pages"], [2])
        self.assertTrue(audit["review_required"])
        self.assertEqual(audit["pages"][1]["output_page"], 2)
        self.assertTrue(0 <= audit["pages"][1]["min_confidence"] <= 1)
        with pdf.open(self.original) as source, pdf.open(self.output) as derived:
            self.assertEqual(len(derived), len(source))
            for a, b in zip(source, derived):
                self.assertEqual(a.get_pixmap().samples, b.get_pixmap().samples)
            self.assertEqual(source[0].get_text(), derived[0].get_text())
            self.assertEqual(derived[2].get_text(), "")
            self.assertFalse(source[1].get_text())
            for phrase in ("16 April 2027", "six months", "£105,188.50"):
                self.assertIn(phrase, derived[1].get_text())
            box = derived[1].search_for("£105,188.50")[0]
            self.assertLess(abs(box.y1 - 202), 12)
            self.assertTrue(derived[1].get_texttrace())
            self.assertTrue(all(s["type"] == 3 for s in derived[1].get_texttrace()))

    def test_no_overwrite_and_no_evidence_for_empty_pages(self):
        with self.assertRaises(FileExistsError):
            scan_ocr.ocr_pdf(self.original, self.original)
        with self.assertRaises(ValueError):
            scan_ocr.ocr_pdf(self.original, self.output, start=0)
        with patch.object(scan_ocr, "_recognise", return_value=[]):
            audit = scan_ocr.ocr_pdf(self.original, self.output, start=4)
        self.assertEqual(audit["pages"][-1]["status"], "no_new_text_review")
        with self.assertRaises(FileExistsError):
            scan_ocr.ocr_pdf(self.original, self.output)

    def test_confident_lookalikes_still_require_review(self):
        rows = [{"box": [0.1, 0.1, 0.6, 0.15], "text": "SITE \u0410", "score": 1.0}]
        with patch.object(scan_ocr, "_recognise", return_value=rows):
            report = scan_ocr.ocr_pdf(self.original, self.output, start=2, end=2)
        self.assertIn("non-Latin letter", report["pages"][1]["lines"][0]["flags"])
        self.assertTrue(report["review_required"])


if __name__ == "__main__":
    unittest.main()
