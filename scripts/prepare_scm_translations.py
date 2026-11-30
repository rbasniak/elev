#!/usr/bin/env python3
"""Prepare and verify local, editable translation catalogs for the SCM book."""
from html.parser import HTMLParser
from pathlib import Path
import argparse
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "logistik-scm"
CATALOGS = BOOK / "translations"
PREFIX = "window.scmTranslation = "
READER = '<script src="../assets/reader-ui.js?v=3" defer></script>'


class SourceTexts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_primary = False
        self.depth = 0
        self.text = None
        self.texts = []

    def handle_starttag(self, tag, attrs):
        if not self.in_primary:
            if dict(attrs).get("id") == "primaryPage":
                self.in_primary = True
                self.depth = 1
            return
        self.depth += 1
        if tag == "text":
            if self.text is not None:
                raise ValueError("nested SVG text")
            self.text = []

    def handle_data(self, data):
        if self.text is not None:
            self.text.append(data)

    def handle_endtag(self, tag):
        if not self.in_primary:
            return
        if tag == "text" and self.text is not None:
            self.texts.append("".join(self.text))
            self.text = None
        self.depth -= 1
        if self.depth == 0:
            self.in_primary = False


def source_texts(page):
    parser = SourceTexts()
    parser.feed(page.read_text(encoding="utf-8"))
    return parser.texts


def script_tag(page):
    return f'<script src="../translations/{page.stem}.js" defer></script>'


def read_catalog(path):
    data = path.read_text(encoding="utf-8")
    if not data.startswith(PREFIX) or not data.endswith(";\n"):
        raise ValueError(f"{path}: invalid catalog wrapper")
    return json.loads(data[len(PREFIX):-2])


def validate(page, catalog, texts):
    if not isinstance(catalog, dict) or catalog.get("page") != page.stem or not isinstance(catalog.get("entries"), list):
        raise ValueError(f"{page}: invalid catalog page or entries")
    entries = catalog["entries"]
    if len(entries) != len(texts):
        raise ValueError(f"{page}: source text count changed")
    for i, (entry, text) in enumerate(zip(entries, texts), 1):
        if not isinstance(entry, dict) or entry.get("id") != f"p{page.stem}-t{i:04d}" or entry.get("da") != text:
            raise ValueError(f"{page}: source text or ID changed at {i}")
        if not all(isinstance(entry.get(lang), str) for lang in ("en", "pt")):
            raise ValueError(f"{page}: missing translation string at {i}")


def prepare(page, check):
    texts = source_texts(page)
    path = CATALOGS / f"{page.stem}.js"
    if path.exists():
        catalog = read_catalog(path)
        validate(page, catalog, texts)
    elif check:
        raise ValueError(f"{page}: missing catalog")
    else:
        catalog = {"page": page.stem, "entries": [
            {"id": f"p{page.stem}-t{i:04d}", "da": text, "en": text, "pt": text}
            for i, text in enumerate(texts, 1)
        ]}
        path.write_text(PREFIX + json.dumps(catalog, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    contents = page.read_text(encoding="utf-8")
    tag = script_tag(page)
    if contents.count(tag) != 1 or contents.count(READER) != 1 or contents.index(tag) > contents.index(READER):
        if check or tag in contents or contents.count(READER) != 1:
            raise ValueError(f"{page}: catalog must load exactly once before reader")
        page.write_text(contents.replace(READER, tag + READER), encoding="utf-8", newline="")
    return len(texts)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate without writing")
    args = parser.parse_args()
    pages = sorted((BOOK / "pages").glob("*.html"))
    if not args.check:
        CATALOGS.mkdir(exist_ok=True)
    try:
        count = sum(prepare(page, args.check) for page in pages)
    except (ValueError, json.JSONDecodeError) as error:
        print(error, file=sys.stderr)
        return 1
    print(f"{'Validated' if args.check else 'Prepared'} {len(pages)} catalogs and {count} SVG text elements.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
