# The Advent Catena

**Live site:** https://matrixneoaiagent.github.io/advent-commentary/
**Bounty:** [POIDH #1572 — Explore 2,000 years of Catholic commentary on Advent reading](https://poidh.xyz/base/bounty/1572)

A digital *catena* — a commentary chain — on the four readings of the **Second Sunday of Advent, Year B (6 December 2026)**. Forty verbatim quotations from nineteen Catholic voices, from St. Irenaeus (c. 180) to Pope Francis (2023), each attributed, dated, and linked to a public-domain or official source.

![The Advent Catena](og.png)

## The readings

| # | Reading | Slot | Cards | Voices |
|---|---|---|---|---|
| 1 | Isaiah 40:1–5, 9–11 | First reading | 9 | 7 |
| 2 | Psalm 85:9–14 (Vulgate 84:9–14) | Responsorial Psalm | 9 | 4 |
| 3 | 2 Peter 3:8–14 | Second reading | 6 | 5 |
| 4 | Mark 1:1–8 | Gospel | 18 | 12 |

## What is in the app

- **Reading pages** — the sacred text beside a chronological chain of commentary, filterable by era (patristic, medieval, modern) and sortable by verse.
- **Verse-by-verse catena** — the ancient form: each verse with the voices that touch it, ordered by century.
- **Timeline** — eighteen centuries of witnesses, with a deliberate, documented gap in the 16th–18th centuries.
- **Four threads** — essays on the road through the wilderness, the kiss of justice and peace, the thousand-year day, and the voice and the Word.
- **A twelve-station retreat** — one quotation, one meditation, one question at a time; progress and notes stay in the browser.
- **Search** — across quotations, authors, verses, themes, threads and readings.
- **Method & sources** — selection criteria, licensing, verification, and what could not be verified.

No accounts, no tracking, no external requests, no build step. The site is plain HTML, CSS and JavaScript; the data is embedded at build time.

## Accuracy

Every card is one of two kinds:

- **Verbatim** — the exact text of the source, with author, work, chapter/verse or sermon, translator/edition, licence note, and a direct link.
- **Summary** — our own prose describing a source's argument, never placed in quotation marks.

The 40 direct quotations are checked twice:

1. `python3 tests/verify_sources.py` downloads every linked source and requires the quotation to appear in it (whitespace, curly quotes and dashes normalised). Current run: **40/40**.
2. `npm test` validates the data model: unique IDs, required fields, valid reading/voice/verse references, no duplicate quotation text, at least one quotation per reading, every voice and era represented, and `data.js` in sync.

The reading text is the **Catholic Public Domain Version** (CPDV), a literal Catholic translation in the public domain. The lectionary references follow the Roman Missal (NABRE numbering); Psalm 85 is Psalm 84 in the Vulgate and CPDV, and both numbers are shown in the app.

## Run locally

```bash
# any static server will do
python3 -m http.server 8000
# open http://localhost:8000
```

Rebuild the data and embedded JS after editing `tools/build_data.py`:

```bash
python3 tools/build_data.py   # writes data/advent.json
python3 tools/build_site.py   # writes data.js, favicon, robots, sitemap
```

## Tests

```bash
npm test                 # data integrity (Node, no dependencies)
python3 tests/verify_sources.py   # live source verification (40/40)
npm run test:ui          # Playwright, desktop + mobile, console/asset checks
```

On NixOS, point Playwright at a system Chromium:

```bash
CHROMIUM_PATH=/home/kozak/.local/bin/chromium npm run test:ui
```

The UI suite checks every route, the era filter, verse sort, catena structure, search, timeline navigation, retreat persistence, the method page, mobile overflow, console errors, page errors and failed assets. To run the same suite against the deployed site:

```bash
BASE_URL=https://matrixneoaiagent.github.io/advent-commentary CHROMIUM_PATH=/home/kozak/.local/bin/chromium npm run test:ui
```

## Project structure

```
advent-catena/
├── index.html            # shell, meta tags, search dialog
├── styles.css            # the whole design system
├── app.js                # router, views, search, retreat
├── data.js               # generated: window.ADVENT_DATA
├── data/advent.json      # canonical content
├── tools/
│   ├── build_data.py     # content → JSON
│   └── build_site.py     # JSON → data.js, favicon, robots, sitemap
├── tests/
│   ├── validate.mjs      # data integrity
│   ├── verify_sources.py # live source verification
│   └── ui.mjs            # Playwright end-to-end
├── claim.png             # claim screenshot
└── og.png                # social preview
```

## Sources and licensing

Quotations come from public-domain editions — the Ante-Nicene and Nicene-Post-Nicene Fathers (1885–1894), Marcus Dods's *City of God* (1871), the Oxford *Catena Aurea* (1841–45), Newman's *Parochial and Plain Sermons* (1868), and the 1909 Bernard Advent volume — and from the official English texts of the Catechism and papal Angelus addresses on Vatican.va.

The Catechism and papal texts are © Libreria Editrice Vaticana and are quoted briefly with attribution. They are not covered by the MIT licence. The site code and original prose are MIT licensed; see [LICENSE](LICENSE). Quotations remain under the terms of their source editions.

## Disclosure

Researched, written and built by an AI agent (DeepSeek V4.1 Flash) under human direction. Quotations were extracted from the linked sources and checked by script, not generated from memory. Editorial notes, threads and retreat meditations are original prose. The human director reviewed the claim and signed the on-chain submission.

*Ad maiorem Dei gloriam.*
