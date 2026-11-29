#!/usr/bin/env python3
"""Live source verification for The Advent Catena.

For every direct quotation in data/advent.json, download the linked source and
require the exact text to appear in it. Whitespace, curly quotes and dashes are
normalised; ellipses split a quotation into fragments, each of which must match.

Usage: python3 tests/verify_sources.py [--no-cache]
"""
import hashlib
import html
import json
import os
import re
import sys
import unicodedata
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "advent.json")
CACHE = os.path.join(ROOT, "tests", ".cache")
UA = "Mozilla/5.0 (compatible; AdventCatena/1.0; source verification)"


def norm(s):
    s = html.unescape(s)
    s = unicodedata.normalize("NFKC", s)
    for a, b in [("“", '"'), ("”", '"'), ("‘", "'"), ("’", "'"), ("—", "-"), ("–", "-"), ("…", "...")]:
        s = s.replace(a, b)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    return s.strip().lower()


def html_to_text(raw):
    raw = re.sub(r"(?is)<(script|style).*?</\1>", " ", raw)
    raw = re.sub(r"(?s)<[^>]+>", "\n", raw)
    lines = [re.sub(r"\s+", " ", html.unescape(x)).strip() for x in raw.split("\n")]
    lines = [x for x in lines if x]
    # CCEL/New Advent print page numbers as standalone lines.
    lines = [x for x in lines if not re.fullmatch(r"\d{1,3}", x)]
    return "\n".join(lines)


def text_url(url):
    if "archive.org/details/" in url:
        ident = url.split("/details/")[1].split("/")[0].split("?")[0]
        return f"https://archive.org/download/{ident}/{ident}_djvu.txt"
    return url


def fetch(url, use_cache=True):
    os.makedirs(CACHE, exist_ok=True)
    key = hashlib.sha256(url.encode()).hexdigest()[:16]
    path = os.path.join(CACHE, key + ".txt")
    if use_cache and os.path.exists(path) and os.path.getsize(path) > 1000:
        return open(path, encoding="utf-8", errors="ignore").read()
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=90) as r:
        raw = r.read().decode("utf-8", "ignore")
    txt = html_to_text(raw) if ("<html" in raw[:2000].lower() or "<!doctype" in raw[:200].lower()) else raw
    with open(path, "w", encoding="utf-8") as f:
        f.write(txt)
    return txt


def main():
    use_cache = "--no-cache" not in sys.argv
    with open(DATA, encoding="utf-8") as f:
        d = json.load(f)
    direct = [q for q in d["quotes"] if q["type"] == "direct"]

    by_url = {}
    for q in direct:
        by_url.setdefault(text_url(q["sourceUrl"]), []).append(q)

    total = passed = 0
    failures = []
    for url, qs in sorted(by_url.items()):
        print(f"\nFetching {url}")
        try:
            raw = fetch(url, use_cache)
        except Exception as e:
            print(f"  ERROR {e}")
            failures.extend((q["id"], f"download failed: {e}") for q in qs)
            total += len(qs)
            continue
        hay = norm(raw)
        for q in qs:
            total += 1
            fragments = [x for x in re.split(r"…|\.\.\.", q["text"]) if x.strip()]
            missing = [f for f in fragments if norm(f) not in hay]
            if missing:
                failures.append((q["id"], missing[0][:100]))
                print(f"  FAIL {q['id']}")
            else:
                passed += 1
                print(f"  ok   {q['id']}")

    print(f"\n{passed}/{total} direct quotations verified against their live sources.")
    if failures:
        print("\nFailures:")
        for qid, why in failures:
            print(f"  - {qid}: {why}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
