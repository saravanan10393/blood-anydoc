# Blood AnyDoc 0.2.0-rc.2

**Deployment decision** — Pilot trusted digital documents with review. The general parser error target passed. The accuracy, RTL and table structure targets remain open. The Wasm has zero host imports. No OCR ran in any engine.

## Original source PDFs

We reran the Blood baseline from `0fabd42`, the candidate and LiteParse 2.26.0 on 10,032 matching inputs (11,966 pages). Output is scored against PyMuPDF 1.26.6 text, using case-folded NFKC alphanumeric tokens counted with multiplicity per page. An error receives zero matches. Recall divides matches by reference tokens. Precision divides matches by emitted tokens. A match does not establish reading order. Only checksums, counts and times are published.

| Dataset | PDFs | Previous Blood recall | New Blood recall | LiteParse recall |
| --- | ---: | ---: | ---: | ---: |
| DocLayNet | 10,000 | 90.368% | 96.680% | 98.452% |
| DocBank sources | 10 | 94.290% | 94.245% | 95.905% |
| FinTabNet sources | 9 | 91.788% | 98.887% | 99.677% |
| GovReport GAO | 4 | 77.568% | 98.209% | 99.918% |
| PubTables sources | 9 | 96.851% | 96.845% | 99.382% |
| **All** | **10,032** | **90.554%** | **96.991%** | **98.623%** |

| Metric | Previous Blood | New Blood | LiteParse |
| --- | ---: | ---: | ---: |
| Parser errors | 55 | 0 | 0 |
| Empty outputs | 184 | 186 | 188 |
| Token precision | 71.00% | 94.97% | 97.35% |
| Shared-success median | 0.936 ms | 0.992 ms | 21.361 ms |

All 186 empty Blood results also had zero reference tokens. Two formerly rejected PDFs have empty streams declared as compressed. The fixes also restored saved font selections, handled Japanese CID encodings and stopped inserting spaces at individual glyph advances. **782 documents gained matching tokens and 268 lost some**. Small declines in DocBank and PubTables warrant continued review. The test files influenced development.

Each engine ran separately on a shared Linux x86-64 host with Node 24.22.3. One warmup and one measured API call per file, with resident bytes and a reused instance. Both Blood versions used `pdfPages({rtl:'auto'})` with raw layout. LiteParse computed JSON with OCR disabled. Medians cover 9,789 common nonempty successes with reference tokens. Different API work, contention and file sizes preclude a general speedup claim.

[Input hashes and per-file counts](scores.csv) · [Summary and builds](corpus.txt)

## Public RTL documents

The [manifest](rtl-sources.json) pins 26 government publications, 158 pages, from New York City, the IRS, Wandsworth and Israeli ministries. The reference here counts only runs of Hebrew or Arabic-script letters after NFKC, mark and format-control removal. It excludes Latin labels and digits. This is **agreement with an extractor**, especially uncertain for broken Urdu encodings. PyMuPDF itself fragmented words and returned unrelated characters on some pages. The Persian sample is a single guide. Some NYC publications reuse the same text at different sizes.

| Language | Files | Pages | Previous Blood | New Blood | LiteParse |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arabic | 15 | 67 | 8.30% | 95.32% | 83.67% |
| Hebrew | 3 | 18 | 99.34% | 99.34% | 97.49% |
| Persian | 1 | 20 | 16.36% | 98.54% | 97.44% |
| Urdu | 7 | 53 | 37.48% | 53.68% | 49.52% |
| **All** | **26** | **158** | **46.38%** | **84.91%** | **80.10%** |

An additional first-page check used 18 short phrases transcribed from rendered headings. Whitespace was collapsed. Both the candidate and LiteParse recovered 11/18 in sequence. The previous build recovered 5. The Persian cover illustrates why overall recall can conceal reversed headings. Inspect uncertain pages and retry with explicit source order. The [synthetic suite](synthetic.json) still scored 144/148 automatically and 148/148 with known order. These cases informed development, including Persian directional cues. Obtain independent human transcripts before certifying multilingual accuracy.

[Results per publication](rtl-results.json)

## Table structure

On 67 ICDAR PDFs, 50 produced inferred tables. The candidate recovered 15,756 of 22,349 reference horizontal or vertical adjacent-cell pairs (**70.50% recall**, previously 59.98%). Of 17,097 predicted pairs, **92.16%** matched. The [method](../structure.py) excludes spanning and empty reference cells and pools tables per page. The evaluated changes include separately painted row labels, dot leaders, RTL column order and preserving boundaries around ActualText. Do not use this score to certify financial relationships. Two encrypted PDFs outside ICDAR still fail in the 47-file split.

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
mkdir -p rtl && cd rtl
python "$repo/evaluation/release/rtl.py" prepare
run_engines
python "$repo/evaluation/release/rtl.py" score > rtl-results.json
```

For the separate ICDAR corpus, run `evaluation/layout.mjs` then `evaluation/structure.py` from the prepared [Camelot workspace](../RELEASE.md). For synthetic cases use the [FriBidi generator](../RTL.md).

Run `python evaluation/release/check.py` from the checkout to validate the recorded scores and binary hash. This checks a snapshot. It cannot replace corpus replay. The stricter `--production` command currently fails on general recall, RTL recall and phrase order, and table recall and precision. Do not lower those targets to approve a release.
