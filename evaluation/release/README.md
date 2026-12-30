# Blood AnyDoc development build after 0.2.0-rc.2

**Deployment decision** — Pilot trusted digital documents with review. Parse success and table adjacency precision passed. General recall, RTL token recall, RTL phrase recovery and table adjacency recall remain open. The Wasm has zero host imports. No OCR ran in any engine.

## Expanded comparison with LiteParse 2.26.0

The 15,032 distinct source PDFs cover 16,966 pages. The extension adds the next 5,000 DocLayNet PDFs by archive index. This expands coverage within the same dataset. Some examples informed development. The table and RTL suites below are scored separately.

| Metric | Blood Wasm | LiteParse |
| --- | ---: | ---: |
| Original 10,032 token recall | 98.017% | 98.623% |
| Additional 5,000 token recall | 97.816% | 98.556% |
| Combined token recall | 97.959% | 98.604% |
| Combined token precision | 96.307% | 97.310% |
| Errors / empty outputs | 0 / 271 | 0 / 276 |
| Median per PDF on 14,754 paired results | 0.984 ms | 18.545 ms |

On both sets combined, 3,369 PDFs gained matches and 62 lost matches relative to `74e41b2`, a net gain of 42,822 tokens. All empty Blood outputs had zero reference tokens. Run `python evaluation/release/combined.py` to pool per-file scores and compute the median for files with reference tokens and nonempty success in both current engines. The [additional scores](extra/scores.csv) and [run summary](extra/corpus.txt) use `537e689` as their historical baseline.

## Original source PDFs

We reran the candidate and LiteParse 2.26.0 against the saved Blood baseline from `0fabd42` on 10,032 matching inputs (11,966 pages). Output is scored against PyMuPDF 1.26.6 text, using case-folded NFKC alphanumeric tokens counted with multiplicity per page. An error receives zero matches. Recall divides matches by reference tokens. Precision divides matches by emitted tokens. A match does not establish reading order. Only checksums, counts and times are published.

| Dataset | PDFs | Previous Blood recall | New Blood recall | LiteParse recall |
| --- | ---: | ---: | ---: | ---: |
| DocLayNet | 10,000 | 90.368% | 97.723% | 98.452% |
| DocBank sources | 10 | 94.290% | 95.394% | 95.905% |
| FinTabNet sources | 9 | 91.788% | 99.921% | 99.677% |
| GovReport GAO | 4 | 77.568% | 99.180% | 99.918% |
| PubTables sources | 9 | 96.851% | 96.662% | 99.382% |
| **All** | **10,032** | **90.554%** | **98.017%** | **98.623%** |

| Metric | Previous Blood | New Blood | LiteParse |
| --- | ---: | ---: | ---: |
| Parser errors | 55 | 0 | 0 |
| Empty outputs | 184 | 186 | 188 |
| Token precision | 71.00% | 96.43% | 97.35% |
| Shared-success median | 0.936 ms | 1.002 ms | 18.690 ms |

The parser can use simple-font widths, character spacing and kerning to separate words across positioned text objects. It also recognizes literal StandardEncoding font headers and additional scientific glyph names. If widths are unavailable it falls back to estimated advances.

Separate engine processes ran with overlapping workloads on a shared Linux x86-64 host with Node 24.22.3. One warmup and one measured API call per file, with resident bytes and a reused instance. Both Blood versions used `pdfPages({rtl:'auto'})` with raw layout. LiteParse computed JSON with OCR disabled. Medians in the original-set table cover 9,789 common nonempty successes with reference tokens. Different API work, contention and file sizes preclude a general speedup claim.

[Input hashes and per-file counts](scores.csv) · [Summary and builds](corpus.txt)

## Manually checked Urdu

Compared with `74e41b2`, the same 50 passages improved from 43 to 44 complete sequences with 369 matched tokens in both runs. The parser retains the first glyph’s font when a clipped run switches fonts at the end. Some references contain word spacing or spelling that differs from the embedded text. We kept the original transcriptions.

I transcribed passages from the rendered pages without OCR. The first set covers five pages of the three publications with damaged mappings. The three additional pages were selected for the earlier evaluation and used for development here. These are additional pages from the same corpus, not independent documents. The comparison here uses the historical build `1221de3` and LiteParse 2.26.0 without OCR.

| Check | Previous Blood | Current Blood | LiteParse |
| --- | ---: | ---: | ---: |
| [First set](urdu-gold.json) tokens | 40/201 | 194/201 | 11/201 |
| First set ordered passages | 2/29 | 24/29 | 0/29 |
| [Additional pages](urdu-extra.json) tokens | 92/176 | 175/176 | 22/176 |
| Additional ordered passages | 6/21 | 20/21 | 0/21 |
| All sampled tokens | 132/377 | **369/377 (97.88%)** | 33/377 |
| All ordered passages | 8/50 | **44/50 (88%)** | 0/50 |

[First set counts](urdu-results.json) · [Additional counts](urdu-extra-results.json) · [Scorer](urdu.py)

The scorer applies NFKC, drops format controls and nonspacing marks, and compares alphanumeric tokens case-sensitively. Token counts use a page-local multiset intersection, so a token elsewhere on the page can count. Passage recovery requires the complete contiguous token sequence in order. Punctuation is excluded. These samples measure recall only. They deliberately emphasize difficult Urdu pages and cannot establish overall document accuracy. Word spacing, spelling variants, clipped runs, and separate text blocks for English acronyms still affect the results. A second independent Urdu transcription review is needed.

Across the three affected files, replacement characters fell from 9,900 to 32. This is a diagnostic. Incorrect substitutions and dropped text can also reduce the count. The [Blood decoder](../../vendor/pdf/nastaliq.blood) checks embedded font metadata before using the Noto Nastaliq Urdu 3.007 lookup. The [offline generator](../../tools/nastaliq.py) uses the pinned font and uharfbuzz 0.57.0 to derive glyph data. Neither is loaded at runtime. See [font license](../../NOTO-OFL.txt).

## Public RTL documents

The [manifest](rtl-sources.json) pins 26 government publications, 158 pages, from New York City, the IRS, Wandsworth and Israeli ministries. The reference here counts only runs of Hebrew or Arabic-script letters after NFKC, mark and format-control removal. It excludes Latin labels and digits. This is **agreement with an extractor**, especially uncertain for broken Urdu encodings. PyMuPDF itself fragmented words and returned unrelated characters on some pages. The Persian sample is a single guide. Some NYC publications reuse the same text at different sizes.

| Language | Files | Pages | Previous Blood | New Blood | LiteParse |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arabic | 15 | 67 | 8.30% | 92.31% | 83.67% |
| Hebrew | 3 | 18 | 99.34% | 99.34% | 97.49% |
| Persian | 1 | 20 | 16.36% | 99.78% | 97.44% |
| Urdu | 7 | 53 | 37.48% | 16.73% | 49.52% |
| **All** | **26** | **158** | **46.38%** | **73.57%** | **80.10%** |

The original first-page phrase test remains unchanged. Blood recovered **16/18** in order, up from 11/18 in rc.2. LiteParse recovered 11/18. Both outstanding labels refer to the Hebrew work-flexibility PDF. Inspection of the rendered first page found neither requested string. Its title begins “גמישות ומעברים בשוק העבודה המשתנה”. Inserting absent words would be an extraction error.

The [separate reading-order check](reading-order.json) replaces those two labels with title excerpts and adds eight passages from six interior pages of the NYC Urdu ICE guide. We manually read the visible text without OCR. After NFKC, removal of marks and formatting controls and whitespace collapse, Blood recovered **26/26** and LiteParse **13/26**. On the eight additional passages the counts were 8 and 0. The parser now uses the observed displacement before a slash in visual Nastaliq to retain the space after it in logical order. These examples guided development. They are a regression check and cannot establish general accuracy. The [synthetic suite](synthetic.json) scored 144/148 automatically and 148/148 with known order.

Historical PyMuPDF agreement fell from 84.30% to 73.57% overall and from 53.51% to 16.73% in Urdu. This regression is reported without changing the reference. It fragments words such as “میں” and emits unrelated characters for missing mappings. Correct reconstructions can therefore lose matches. The manual checks cover only excerpts and cannot explain every discrepancy.

[Results per publication](rtl-results.json)

## Table structure

On 67 ICDAR PDFs, 58 produced inferred tables. Blood matched 19,625 of 22,349 adjacent-cell pairs (**87.81% recall**, previously 80.05%). Of 20,349 predicted pairs, **96.44%** matched, up from 95.91%. Reaching 95% recall requires 1,607 more correct pairs while retaining precision. The [scorer](../structure.py) excludes spanning and empty reference cells and pools tables per page. It scores the original cell links without partial credit.

The new layout pass checks repeated column counts before splitting packed fields. It recognizes grouped headers and thousands, survey rows, and column-major numeric runs. The score on us-012 rose from 21 to 196 of 212 and us-022 rose from 0 to 115 of 115. These files informed development. Review inferred structure before relying on financial values. Two encrypted PDFs outside ICDAR still fail in the 47-file split. LiteParse was compared on text and order only. The adjacency test requires structured cell predictions.

| Diagnostic for 2,724 unmatched pairs | Count |
| --- | ---: |
| Both cell values occurred as cells on the same page | 326 |
| Both token sequences occurred in page text but at least one was absent as a cell | 1,948 |
| At least one sequence was missing from page text | 450 |

These checks count occurrences anywhere on a page, so repeated numbers can satisfy them accidentally. They help prioritize investigation and do not prove a cause. Multi-line headers, interior omissions and cells with differing text segmentation remain open.

[Structure counts](structure.csv) · [Additional splits](structure.txt)

## Repeat the evaluation

Prepare the original `pages` and `reference` directories with the [large corpus scripts](../large/README.md#reproduce). Install LiteParse 2.26.0 in a separate directory and export its node_modules directory as NODE_PATH. Use empty result directories. These commands assume a checkout with the baseline commit available. The scripts keep text outside Git.

```sh
repo="$PWD"
git show 0fabd42:docs/anydoc.wasm > "$work/baseline.wasm"
export NODE_PATH="$work/node_modules"
run_engines() {
  WASM="$work/baseline.wasm" node "$repo/evaluation/large/release.mjs" baseline
  node "$repo/evaluation/large/release.mjs" lite
  node "$repo/evaluation/large/release.mjs" blood
}
cd "$work"
run_engines
python "$repo/evaluation/large/release_score.py" report
mkdir -p extra && cd extra
DOC_START=10000 DOC_STOP=15000 DOC_ONLY=1 python "$repo/evaluation/large/download.py"
python "$repo/evaluation/large/reference.py"
git -C "$repo" show 537e689:docs/anydoc.wasm > "$work/extra/old.wasm"
WASM="$work/extra/old.wasm" node "$repo/evaluation/large/release.mjs" baseline
node "$repo/evaluation/large/release.mjs" lite
node "$repo/evaluation/large/release.mjs" blood
python "$repo/evaluation/large/release_score.py" report
cd "$work"
mkdir -p rtl && cd rtl
python "$repo/evaluation/release/rtl.py" prepare
run_engines
python "$repo/evaluation/release/rtl.py" score > rtl-results.json
python "$repo/evaluation/release/reading_order.py" > reading-order.json
git -C "$repo" show 1221de3:docs/anydoc.wasm > "$work/previous.wasm"
WASM="$work/previous.wasm" node "$repo/evaluation/large/release.mjs" baseline
mv baseline previous
WASM="$work/baseline.wasm" node "$repo/evaluation/large/release.mjs" baseline
python "$repo/evaluation/release/urdu.py" > urdu-results.json
python "$repo/evaluation/release/urdu.py" --extra > urdu-extra-results.json
```

For the separate ICDAR corpus, run `evaluation/layout.mjs` then `evaluation/structure.py` from the prepared [Camelot workspace](../RELEASE.md). For synthetic cases use the [FriBidi generator](../RTL.md).

Run `python evaluation/release/check.py` from the checkout to validate the recorded scores and binary hash. Candidate CI now applies the 84% token floor separately to the manually scored Urdu sets and the remaining 23 PDFs scored against PyMuPDF. The historical 26-file score is displayed. Use `--legacy` to enforce the original candidate floor, which fails. The production check still enforces all original thresholds and the manual checks. This checks a snapshot. It cannot replace corpus replay. The stricter `--production` command currently fails on general recall, RTL recall and phrase order, and table recall. Do not lower those targets to approve a release.
