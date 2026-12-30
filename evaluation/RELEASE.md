# Previous Blood AnyDoc release candidate

See the [current assessment, results and open gates](release/README.md). The artifact checksums and CI description below are historical.

**Recommendation** — Pilot on trusted, digitally authored documents. Preserve originals and review critical values. Automatic financial table ingestion, arbitrary public uploads and documents needing OCR remain outside the validated scope.

The release artifact is 707,487 bytes. SHA-256 is `15b59aa2954943d24487bf0fd4dcea06be10c43c2d79ca0a2ca00461a79c1b51`. All conversion logic runs in Blood compiled to zero-import Wasm. No OCR or external document service was used.

## PDF extraction

| ICDAR 2013, 67 PDFs | Cell text recovered | Nonempty documents | Warm median |
| --- | ---: | ---: | ---: |
| Previous Blood candidate 8a3ea1d | 13,228 / 13,699 (96.56%) | 67 | 1.56 ms |
| Current Blood candidate | 13,450 / 13,699 (98.18%) | 67 | 1.11 ms |
| LiteParse 2.26.0, OCR off | 13,299 / 13,699 (97.08%) | 67 | 91.87 ms |

The earlier Blood and LiteParse readings are historical. See the [scoring method](README.md#method) and [per-file results](candidate.csv). Timing uses warm raw Markdown for Blood and page text from JSON for LiteParse. The builds were run separately on shared infrastructure. These numbers cannot establish a general speedup. The two Type 1 files that previously yielded zero annotated matches now recover 52/64 and 123/140. Embedded font handling is limited to known encodings and explicit mappings.

**Table structure** — In auto mode 44 of 67 PDFs produced inferred tables. The candidate matched 13,404 of 22,349 reference adjacent-cell pairs, or **59.98% recall**. Of 14,480 predicted pairs, **92.57%** matched. A match requires the same page, direction (right or below), and both normalized cell texts. The script counts repeated pairs up to their multiplicity and skips empty or spanning reference cells. It pools tables on a page, so a match does not prove correct table identity. Spans are tested separately on a tagged fixture. Column reading order has regression fixtures and no corpus-level accuracy estimate. The glyph score cannot assess missing content or reading order.

## Other PDFs

Two additional splits used Camelot fixtures outside the ICDAR directories. The 47-file set uses direct PDF children of tests/files up to 4 MiB. The 27-file set uses direct PDF children of tests/files/tabula with the same limit and excludes exact duplicate file contents from earlier sets. All figures below measure multiset token overlap with PyMuPDF 1.26.6 digital text. They do not measure reading order, table structure or OCR accuracy.

| Split | Reference files with text | First run with text | Retest with text | First token recall | Retest token recall |
| --- | ---: | ---: | ---: | ---: | ---: |
| 47 PDFs | 44 | 35 | 43 | 86.97% | 92.44% |
| 27 PDFs | 27 | 23 | 27 | 86.92% | 97.55% |

After each first run we used the failures to improve decoding. Retests are development results. See [first split](initial-structure.csv), [second split](validation-first.csv) and [final results](structure.csv). The two rejected files were encrypted. Two other files in the 47-file set had no digital reference text. Arabic text recovery remained low on arabic.pdf. The high glyph score on that document illustrates why confidence alone cannot certify completeness. No encrypted document was decrypted.

## Office and memory

- Word produced output on 10/10 documents and recovered 138/142 body tokens.
- PowerPoint produced output on 7/10 decks by default, up from 4/10. All 388 cached index/category/value triples across four chart decks matched. The check compares triples within each document, independent of series identity and ordering. Notes are opt-in. Two notes fixtures and a grouped-shape fixture lack default body output.
- Excel produced output on 10/10 workbooks, matching 1,419,343/1,420,807 stored tokens. One large workbook dominates that score. The reference includes hidden cells that the parser omits.
- For customerfeedback.xlsx, the median peak process RSS fell from 162.3 to 139.3 MiB (14.16%) across three fresh processes per version. All six outputs had the same SHA-256. Cold median conversion times were similar at 2.07 and 2.08 seconds. See [measurements](memory.json). The scanner accepts XML in 64 KiB chunks. ZIP inflation and the final output remain buffered.

## Verification and reproduction

Use Node 24, Python 3, Blood 0.0.27 and the pinned fixtures in the [original evaluation guide](README.md#reproduce). The archive and document contents are excluded from Git. Run the following after fetching the fixtures and preparing the original reference outputs. Use a scratch evaluation directory if retaining historical CSV files.

```sh
npm test
python3 tests/office.py
python3 evaluation/check_limits.py
node tests/compare.mjs | diff -u compatibility.txt -
cd evaluation
python3 -m pip install PyMuPDF==1.26.6
python3 holdout.py
node layout.mjs
python3 structure.py
node bench.mjs after
python3 score.py
python3 charts.py
node memory.mjs ../docs/anydoc.wasm data/customerfeedback.xlsx
```

The local suite covers the checked-in Wasm, CLI, isolated worker, offline studio worker, malformed data, recursion limits, input bounds and spreadsheet size boundaries. The 54-document compatibility comparison remains unchanged. The included GitHub Actions workflow exercises the committed Wasm. It does not compile Blood, replay the downloaded corpus or substitute for an external security review.
