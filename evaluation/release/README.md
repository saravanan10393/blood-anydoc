# Blood AnyDoc development build after 0.2.0-rc.2

**Deployment decision** — Pilot trusted digital documents with review. Parse success and table adjacency precision passed. General recall, RTL token recall, RTL phrase recovery and table adjacency recall remain open. The Wasm has zero host imports. No OCR ran in any engine.

## Original source PDFs

We reran the candidate and LiteParse 2.26.0 against the saved Blood baseline from `0fabd42` on 10,032 matching inputs (11,966 pages). Output is scored against PyMuPDF 1.26.6 text, using case-folded NFKC alphanumeric tokens counted with multiplicity per page. An error receives zero matches. Recall divides matches by reference tokens. Precision divides matches by emitted tokens. A match does not establish reading order. Only checksums, counts and times are published.

| Dataset | PDFs | Previous Blood recall | New Blood recall | LiteParse recall |
| --- | ---: | ---: | ---: | ---: |
| DocLayNet | 10,000 | 90.368% | 96.964% | 98.452% |
| DocBank sources | 10 | 94.290% | 94.245% | 95.905% |
| FinTabNet sources | 9 | 91.788% | 99.280% | 99.677% |
| GovReport GAO | 4 | 77.568% | 98.983% | 99.918% |
| PubTables sources | 9 | 96.851% | 96.582% | 99.382% |
| **All** | **10,032** | **90.554%** | **97.285%** | **98.623%** |

| Metric | Previous Blood | New Blood | LiteParse |
| --- | ---: | ---: | ---: |
| Parser errors | 55 | 0 | 0 |
| Empty outputs | 184 | 186 | 188 |
| Token precision | 71.00% | 95.80% | 97.35% |
| Shared-success median | 0.936 ms | 0.797 ms | 21.507 ms |

All 186 empty Blood results also had zero reference tokens. Compared with rc.2, 1512 documents gained matching tokens and 254 lost some, with a net gain of 15,061 matches. PubTables recall declined from 96.845% to 96.582%. The changes include reduced spurious word breaks, narrower table gap detection and a fallback for some embedded Latin TrueType subsets without an encoding. The test files influenced development.

Each engine ran separately on a shared Linux x86-64 host with Node 24.22.3. One warmup and one measured API call per file, with resident bytes and a reused instance. Both Blood versions used `pdfPages({rtl:'auto'})` with raw layout. LiteParse computed JSON with OCR disabled. Medians cover 9,789 common nonempty successes with reference tokens. Different API work, contention and file sizes preclude a general speedup claim.

[Input hashes and per-file counts](scores.csv) · [Summary and builds](corpus.txt)

## Public RTL documents

The [manifest](rtl-sources.json) pins 26 government publications, 158 pages, from New York City, the IRS, Wandsworth and Israeli ministries. The reference here counts only runs of Hebrew or Arabic-script letters after NFKC, mark and format-control removal. It excludes Latin labels and digits. This is **agreement with an extractor**, especially uncertain for broken Urdu encodings. PyMuPDF itself fragmented words and returned unrelated characters on some pages. The Persian sample is a single guide. Some NYC publications reuse the same text at different sizes.

| Language | Files | Pages | Previous Blood | New Blood | LiteParse |
| --- | ---: | ---: | ---: | ---: | ---: |
| Arabic | 15 | 67 | 8.30% | 92.27% | 83.67% |
| Hebrew | 3 | 18 | 99.34% | 99.34% | 97.49% |
| Persian | 1 | 20 | 16.36% | 99.78% | 97.44% |
| Urdu | 7 | 53 | 37.48% | 53.51% | 49.52% |
| **All** | **26** | **158** | **46.38%** | **84.30%** | **80.10%** |

The original first-page phrase test remains unchanged. Blood recovered **16/18** in order, up from 11/18 in rc.2. LiteParse recovered 11/18. Both outstanding labels refer to the Hebrew work-flexibility PDF. Inspection of the rendered first page found neither requested string. Its title begins “גמישות ומעברים בשוק העבודה המשתנה”. Inserting absent words would be an extraction error.

The [separate reading-order check](reading-order.json) replaces those two labels with title excerpts and adds eight passages from six interior pages of the NYC Urdu ICE guide. We manually read the visible text without OCR. After NFKC, removal of marks and formatting controls and whitespace collapse, Blood recovered **25/26** and LiteParse **13/26**. On the eight additional passages the counts were 7 and 0. Blood joined the two forms separated by a slash on page 5 without a space after the slash. These examples guided development. They are a regression check and cannot establish general accuracy. The [synthetic suite](synthetic.json) scored 144/148 automatically and 148/148 with known order.

The historical RTL token score fell from 84.91% to 84.30%. The reference splits Urdu words such as “میں” into fragments and reverses some Arabic ligatures, including the pair in “الضرائب”. Correcting these can lower overlap. Real extraction errors also persist. The yellow card, sanctuary laws and detention guide in Urdu contain thousands of replacement characters where the embedded glyphs lack reliable Unicode mappings. An independently transcribed corpus is needed to distinguish missing text from reference errors.

[Results per publication](rtl-results.json)

## Table structure

On 67 ICDAR PDFs, 51 produced inferred tables. The candidate recovered 16,729 of 22,349 reference horizontal or vertical adjacent-cell pairs (**74.85% recall**, up from 70.50% in rc.2). Of 17,493 predicted pairs, **95.63%** matched, up from 92.16%. The [method](../structure.py) excludes spanning and empty reference cells and pools tables per page. The evaluated changes include repeated numeric rows with packed or vertically stacked values and spacing based on the preceding text length. Do not use this score to certify financial relationships. Two encrypted PDFs outside ICDAR still fail in the 47-file split.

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
python "$repo/evaluation/release/reading_order.py" > reading-order.json
```

For the separate ICDAR corpus, run `evaluation/layout.mjs` then `evaluation/structure.py` from the prepared [Camelot workspace](../RELEASE.md). For synthetic cases use the [FriBidi generator](../RTL.md).

Run `python evaluation/release/check.py` from the checkout to validate the recorded scores and binary hash. This checks a snapshot. It cannot replace corpus replay. The stricter `--production` command currently fails on general recall, RTL recall and phrase order, and table recall. Do not lower those targets to approve a release.
