# Blood AnyDoc accuracy assessment

**Use with review.** The 99% general and RTL targets and 95% table recall target remain open. The parser uses Blood 0.0.28, zero Wasm imports and no OCR. Wasm shrank from 986,897 to 934,941 bytes relative to [b892b1d](https://github.com/saravanan10393/blood-anydoc/tree/b892b1d/evaluation/release). See [AgentDocBench](../agentdoc/README.md) for the separate automatic Markdown comparison. The build now uses `--opt s` with full LTO. The four-engine sample, Office timing and paired timing files here describe the earlier build.

## General text

The [first run](scores.csv) and [extension](extra/scores.csv) cover 15,032 unique PDFs and 16,966 pages from DocLayNet, DocBank, FinTabNet, GovReport and PubTables. The new page API run used automatic RTL and raw layout. Saved baseline and LiteParse 2.26.0 results were reused on matching hashes. Page-local multiset overlap against PyMuPDF 1.26.6 counts case-folded NFKC alphanumeric tokens. This measures agreement and ignores order. Some examples guided development.

| Metric | b892b1d | Candidate | LiteParse |
| --- | ---: | ---: | ---: |
| Recall | 98.04% | 98.84% | 98.60% |
| Precision | 96.40% | 98.10% | 97.31% |
| Empty results | 271 | 271 | 276 |
| Errors | 0 | 0 | 0 |

Against b892b1d, 2,694 files gained matches and 25 lost matches, for a net gain of 57,800. Across 14,754 nonempty pairs median page API time per PDF was 0.589 ms for Blood and 19.667 ms for LiteParse. Separate runs on shared hardware cannot establish a speedup. Run `python evaluation/release/combined.py` to pool the scores.

Compared with 5475fc5, 2,090 files gained matches and 29 lost up to eight each, for a net gain of 36,062. Reaching 99% requires another 11,659 matches across 7,201,632 reference tokens. The reader recognizes TeX Cork encoding and uses glyph advances to keep superscripts and subscripts separate. Sparse headers and numeric columns recovered 273 more correct pairs across nine labeled PDFs. Table precision fell from 96.75% to 96.63%.

## Manually checked Urdu

[First set](urdu-results.json) and [additional pages](urdu-extra-results.json) cover eight pages of three publications with damaged mappings. The unchanged transcriptions test page-local token matches and contiguous ordered sequences after NFKC and removal of marks, formatting controls and punctuation. These development cases need independent validation.

| Metric | b892b1d | New Blood | LiteParse |
| --- | ---: | ---: | ---: |
| Tokens | 371/377 | 375/377 | 33/377 |
| Complete passages | 46/50 | 48/50 | 0/50 |

The parser retains dot information across clipped text objects in Noto Nastaliq Urdu 3.007 and infers additional Urdu word boundaries in automatic mode. On damaged pages, automatic visual reordering now infers spaces in joined place names using a small list generated from Unicode CLDR 48 by `tools/urdu_places.mjs`. These spaces are inferred. The two sets recovered 200/201 and 175/176 tokens, or 99.47% combined. Two passages still differ in spelling.

## Public RTL documents

The [manifest](rtl-sources.json) pins 26 government publications, 158 pages, from New York City, the IRS, Wandsworth and Israeli ministries. The reference here counts only runs of Hebrew or Arabic-script letters after NFKC, mark and format-control removal. It excludes Latin labels and digits. This is **agreement with an extractor**, especially uncertain for broken Urdu encodings. PyMuPDF itself fragmented words and returned unrelated characters on some pages. The Persian sample is a single guide. Some NYC publications reuse the same text at different sizes.

[Across 26 files](rtl-results.json), Blood matched 19,473 of 26,456 tokens (73.61%). LiteParse matched 21,191 (80.10%). Outside the three damaged publications Blood reached 84.89%. Automatic ordering now uses repeated word-final Arabic ta marbuta as evidence when other signals tie.

The original first-page phrase test remains unchanged. Blood recovered **16/18** in order, up from 11/18 in rc.2. LiteParse recovered 11/18. Both outstanding labels refer to the Hebrew work-flexibility PDF. Inspection of the rendered first page found neither requested string. Its title begins “גמישות ומעברים בשוק העבודה המשתנה”. Inserting absent words would be an extraction error.

The [separate reading-order check](reading-order.json) replaces those two labels with title excerpts and adds eight passages from six interior pages of the NYC Urdu ICE guide. We manually read the visible text without OCR. After NFKC, removal of marks and formatting controls and whitespace collapse, Blood recovered **26/26** and LiteParse **13/26**. On the eight additional passages the counts were 8 and 0. The parser now uses the observed displacement before a slash in visual Nastaliq to retain the space after it in logical order. These examples guided development. They are a regression check and cannot establish general accuracy. The [synthetic suite](synthetic.json) scored 144/148 automatically and 148/148 with known order.

## Table structure

Across 67 ICDAR PDFs, Blood detected tables in 60 and recovered 20,237 of 22,349 labeled adjacent-cell pairs, up from 19,825. Recall rose from 88.71% to 90.55%. Precision rose from 96.50% to 96.63% on 20,943 predictions. No labeled document lost correct pairs. The [scorer](../structure.py) excludes spanning and empty cells and pools tables per page.

Reaching 95% requires 995 more correct pairs. Of 2,112 misses, 1,432 had both sequences in text only, 232 had both cells found and 448 lacked a sequence in text. Two encrypted files in the separate 47-file split still fail. See [per-file results](structure.csv) and [diagnostics](structure.txt).

## Repeat the evaluation

Prepare the original `pages` and `reference` directories with the [large corpus scripts](../large/README.md#reproduce). Install LiteParse 2.26.0 in a separate directory and export its node_modules directory as NODE_PATH. Use empty result directories. These commands assume a checkout with the baseline commit available. The scripts keep text outside Git.

```sh
repo="$PWD"
git show b892b1d:docs/anydoc.wasm > "$work/baseline.wasm"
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
git -C "$repo" show b892b1d:docs/anydoc.wasm > "$work/extra/old.wasm"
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
ln -s baseline previous
python "$repo/evaluation/release/urdu.py" > urdu-results.json
python "$repo/evaluation/release/urdu.py" --extra > urdu-extra-results.json
```

For the separate ICDAR corpus, run `evaluation/layout.mjs` then `evaluation/structure.py` from the prepared [Camelot workspace](../RELEASE.md). For synthetic cases use the [FriBidi generator](../RTL.md).

## Regression gates

Run `python evaluation/release/check.py` to verify the recorded evidence against the Wasm hash and fixed floors from 2df5333. CI checks the two general corpora separately (5,058,127/5,117,627 and 2,059,830/2,084,005), plus pooled precision and zero parser errors. It also checks both manually scored Urdu sets separately, all 26 reading-order examples, historical RTL agreement, the other 23 RTL documents, and the digital PDF scores. The table gate requires at least 20,237/22,349 recall and 20,237/20,943 precision. Thresholds use unrounded values. Regenerating the reports cannot reset the thresholds.

These checks validate recorded measurements. CI also replays the small AgentDocBench suite. The larger corpora require a separate replay for each new build. Use `--legacy` for the former 84% historical RTL requirement. Use `--production` to enforce the longer-term targets as well as the regression floors. Both stricter checks still fail. The remaining production gaps include general recall, RTL agreement, complete Urdu passages, table recall and digital PDF document, text and table scores.
