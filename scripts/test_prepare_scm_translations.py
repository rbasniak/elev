import unittest
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

import prepare_scm_translations as catalogs
from prepare_scm_translations import SourceTexts, validate


class TranslationCatalogTests(unittest.TestCase):
    def setUp(self):
        self.page = Path("0013.html")
        self.catalog = {
            "page": "0013",
            "entries": [{"id": "p0013-t0001", "da": "Kilde \ue000 ", "en": "Kilde \ue000 ", "pt": "Fonte"}],
        }

    def test_extracts_exact_svg_text_and_characters_without_including_navigation(self):
        parser = SourceTexts()
        parser.feed('<svg><text>outside</text></svg><div id="primaryPage"><svg><text>A &amp; B \ue000 </text></svg></div>')
        self.assertEqual(parser.texts, ["A & B \ue000 "])

    def test_accepts_placeholders_and_edited_translations(self):
        validate(self.page, self.catalog, ["Kilde \ue000 "])

    def test_rejects_source_changes_and_id_misalignment(self):
        with self.assertRaisesRegex(ValueError, "source text or ID changed"):
            validate(self.page, self.catalog, ["changed"])
        self.catalog["entries"][0]["id"] = "p0013-t0002"
        with self.assertRaisesRegex(ValueError, "source text or ID changed"):
            validate(self.page, self.catalog, ["Kilde \ue000 "])

    def test_rejects_missing_language_and_text_count_changes(self):
        del self.catalog["entries"][0]["en"]
        with self.assertRaisesRegex(ValueError, "missing translation string"):
            validate(self.page, self.catalog, ["Kilde \ue000 "])
        with self.assertRaisesRegex(ValueError, "source text count changed"):
            validate(self.page, self.catalog, [])

    def test_preparing_again_preserves_existing_translations_and_detects_source_drift(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            page = root / "0013.html"
            page.write_text(catalogs.READER + '<div id="primaryPage"><svg><text>Kilde</text></svg></div>', encoding="utf-8")
            with patch.object(catalogs, "CATALOGS", root):
                catalogs.prepare(page, False)
                path = root / "0013.js"
                data = catalogs.read_catalog(path)
                data["entries"][0]["pt"] = "Fonte"
                path.write_text(catalogs.PREFIX + json.dumps(data) + ";\n", encoding="utf-8")
                catalogs.prepare(page, False)
                self.assertEqual(catalogs.read_catalog(path)["entries"][0]["pt"], "Fonte")
                page.write_text(page.read_text(encoding="utf-8").replace("Kilde", "Alterado"), encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "source text or ID changed"):
                    catalogs.prepare(page, False)
                self.assertEqual(catalogs.read_catalog(path)["entries"][0]["pt"], "Fonte")


if __name__ == "__main__":
    unittest.main()
