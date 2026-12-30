# Complex document evaluation without OCR

This historical run describes commit 8a3ea1d. See [current release checks](RELEASE.md) for the updated build.

## Findings

Blood recovered 13,228 of 13,699 annotated cell texts across 67 PDFs. That leaves 471 misses, 204 of them in just two files. No PDF lost cell matches relative to the baseline. Blood produced no detected Markdown table separators for these PDFs. Text recovery alone cannot show whether figures still belong to the correct rows and columns.

| PDF reader | Nonempty | Cell text found | Files at ≥90% | Median ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Blood f9333bc | 12/67 | 391 (2.85%) | 7 | 1.49 | 3.98 |
| Blood candidate | 67/67 | 13,228 (96.56%) | 59 | 1.56 | 9.50 |
| LiteParse 2.26.0 | 67/67 | 13,299 (97.08%) | 55 | 91.87 | 399.94 |

On the 51 PDFs where both the candidate and LiteParse recovered at least 90%, median times were 1.29 ms and 88.24 ms respectively. Mean per-document recall across all 67 was 93.11% and 93.42%. These are local warm runs. The baseline timed only its 12 successes.

### What changed

- Fixed-width Unicode mappings, ranges, arrays, WinAnsi and selected ligatures restored missing glyphs. Unmapped Identity-H codes now yield a replacement character so surrounding text survives.
- 25 EU files shared an invalid unused cross-reference entry. Replacing that entry alone in diagnostic copies restored conversion in all 25. The Blood reader now treats this specific zero-offset slot as unavailable. The reported runs used untouched files.
- XLSX worksheet XML can expand to 32 MiB. Other entries retain the 16 MiB limit and the archive stays capped at 64 MiB. Generated boundary tests cover acceptance and rejection.

| Office format | Nonempty before → after | Candidate reference tokens found | Median ms |
| --- | ---: | ---: | ---: |
| DOCX | 10 → 10 | 138 / 142 | 0.21 |
| PPTX | 4 → 4 | 101 / 101 | 0.18 |
| XLSX | 9 → 10 | 1,419,343 / 1,420,807 | 1.95 |

Only eight Word documents and four decks had scorable body tokens. Of the six empty presentations, three contain chart caches, two contain notes XML with text, and one contains grouped shapes. The three chart decks contain 871 cached point values outside this metric.

The 7.5 MiB customerfeedback.xlsx has a 29.5 MiB worksheet. It went from rejection to full token recall in 3.77 seconds median. It contributes over 99% of XLSX tokens. The remaining token deficit comes from Opportunity Tracking, which has a hidden sheet with 976 stored values. Blood deliberately skips hidden sheets while the reference includes them.

### Next priorities

1. Reconstruct PDF tables with positioned text and evaluate row, column and spanning-cell assignments against ICDAR structure XML. Verify financial signs and decimals separately.
2. Decode embedded Type 1 encodings and surface low-confidence pages. Both eu-026 and eu-027 had zero cell matches and mostly replacement characters. LiteParse matched all 204 cells.
3. Add chart data and optional notes to PowerPoint output. Benchmark large spreadsheet memory and latency. Validate against a second corpus before making general performance claims.

## Method

Tested 97 public documents. This is a targeted stress test, not a representative sample of production files. The PDF changes were developed on these examples. A held-out corpus is needed to estimate generalization.

- **PDF** — 67 US and EU documents, 238 pages and 156 annotated tables from the [ICDAR 2013 competition dataset in Camelot](https://github.com/camelot-dev/camelot/tree/454590a04f56e8ee6b003241547cc4d38a93081e/tests/files/tabula/icdar2013-dataset). Each file uses its matching stem’s structure XML. Four unpaired annotation files were excluded. PyMuPDF found digital text in all 67 files. No image recognition was used.
- **Office** — 10 DOCX from python-docx, 10 PPTX from python-pptx, 5 XLSX from Excelize and 5 Microsoft Power BI samples. [Manifest](office.json) lists pinned sources and Git blob IDs. The selection exercises tables, notes, charts, links, sections, merge handling and large worksheets.
- **PDF metric** — Look for each annotated cell’s contiguous alphanumeric token sequence anywhere in the document. Normalize with Unicode NFKC and case folding. Ignore cells without tokens. Cap credit for duplicate sequences by occurrence count. The denominator includes failed files. Matching ignores punctuation, so a sign or currency symbol can be lost. Overlapping matches and surrounding prose can give credit. This measures text availability, with no guarantee about precision, order, layout, numeric fidelity or cell positions.
- **Office metric** — Multiset recall of normalized tokens in document body XML, slide text elements or worksheet cell values, including shared strings and cached values. This excludes formatting, speaker notes, chart caches, model data and formula evaluation. Blank references have no percentage. Tokenization across XML runs may differ from rendered text.
- **Runtime** — Node 24.22.3, Linux x86-64, AMD EPYC 7763 shared host. Input bytes are resident. One warm-up then five timed conversions per nonempty file, checking deterministic output. The CSV reports per-file medians in milliseconds. Summary times exclude failures, disk reads and initialization. The runs used separate processes and shared resources. LiteParse 2.26.0 used page text from JSON with OCR disabled. Blood used Markdown with explicit format hints. These outputs and successful subsets differ. Timings are descriptive only.
- A separate upstream Firecrawl AnyDoc Wasm trial encountered Node out-of-memory failures on US PDFs. It was stopped and excluded from the comparison.

## Reproduce

Use a checkout with baseline commit f9333bc available, Python 3, curl and Node 24. The current Wasm is checked in. Run from the project root. The download script fetches public fixtures into an ignored directory. Keep the source licenses with any redistributed data.

```sh
npm ci
npm test
python3 evaluation/check_limits.py
cd evaluation
git show f9333bc:docs/anydoc.wasm > before.wasm
python3 get.py
npm install --prefix ./node_modules/lite-reference @llamaindex/liteparse@2.26.0
node bench.mjs before
node bench.mjs after
NODE_PATH="$PWD/node_modules/lite-reference/node_modules" node bench.mjs lite
python3 score.py
```

See [per-file results](results.csv). The pipe_table field is a Markdown separator heuristic only. The unknown column counts Unicode replacement characters. All reading changes run in Blood compiled to Wasm. JavaScript and Python here run the benchmark and score its output.
