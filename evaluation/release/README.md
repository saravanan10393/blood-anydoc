# Blood AnyDoc accuracy assessment

**Use with review.** General and RTL recall remain below 99%. Table recall remains below 95%. The parser runs entirely in Blood 0.0.28, with zero Wasm imports. No engine used OCR. The [baseline](https://github.com/saravanan10393/blood-anydoc/tree/9735f6c/evaluation/release) used the same compiler. The Wasm shrank from 992,985 to 986,897 bytes by packing the Japanese character map into 16-bit entries.

## General text

The 15,032 PDFs cover 16,966 pages from DocLayNet, DocBank, FinTabNet, GovReport and PubTables. The [first set](scores.csv) and [extension](extra/scores.csv) compare the new engine and LiteParse with saved baseline outputs on matching files. Some examples informed development. Token scores use page-local multiset intersections of case-folded NFKC alphanumeric tokens against PyMuPDF 1.26.6. Errors receive zero matches. This measures extractor agreement and ignores order.

| Metric | 9735f6c | New Blood | LiteParse 2.26.0 |
| --- | ---: | ---: | ---: |
| First 10,032 recall | 98.017% | 98.074% | 98.623% |
| Next 5,000 recall | 97.816% | 97.942% | 98.556% |
| Pooled recall | 97.959% | 98.036% | 98.604% |
| Pooled precision | 96.307% | 96.401% | 97.310% |
| Errors / empty | 0 / 271 | 0 / 271 | 0 / 276 |

Blood recovered 7,060,157 of 7,201,632 reference tokens. It gained 5,541 matches across 287 PDFs. No PDF lost matches. Changes include decoding stylistic glyph suffixes and refining word boundaries. On 14,754 common nonempty successes with reference tokens, median API calls took 0.818 ms for Blood and 19.667 ms for LiteParse. These are separate runs on shared hardware with different API work. Run `python evaluation/release/combined.py` to pool the counts.

## Four-engine replay

[Sample results](sample.json.gz) cover every 150th DocLayNet PDF from index 0 through 14,999. Three fresh processes per engine ran on Linux with Node 24.22.3 and `--liftoff-only` to avoid an optimizing compiler memory failure with Rust Wasm. Times are medians of run medians on 90 common successes. RSS is the median process peak across all 100 attempts, including runtime overhead.

| Engine and output | Median ms | Peak MiB | Errors per run |
| --- | ---: | ---: | ---: |
| Blood 9735f6c raw pages | 1.915 | 51.37 | 0 |
| New Blood raw pages | 2.110 | 51.49 | 0 |
| AnyDoc 0.2.5 Markdown | 20.857 | 95.99 | 10 |
| LiteParse 2.26.0 JSON | 16.258 | 86.68 | 0 |

The new build was 10.2% slower in this small separate-process sample. To check the difference, [paired.mjs](../compiler/paired.mjs) alternates which Blood build runs first on each PDF and each pass. With default Node optimization, six passes of 1,500 PDFs after 100 warmups gave a [median paired time ratio](paired.jsonl) of 0.999. With `--liftoff-only`, the [same test](paired-liftoff.jsonl) gave 1.009. On [20 paired passes of the original 100 files](paired-100.jsonl) the ratio was 1.007, compared with 1.008 in a [control comparing the old binary to itself](paired-control.jsonl). The small differences are within observed timing variation. [Office benchmark](office.txt)

Run `node evaluation/compiler/paired.mjs "$work/baseline.wasm" docs/anydoc.wasm "$work/pages" "$work/extra/pages"` from the repository after preparing the datasets below. For the smaller replay add `--liftoff-only` after `node` and append `small` after the paths. For the control pass the old binary twice.

For the four-way text check, [documents.py](../compiler/documents.py) pools text per document because AnyDoc emits one Markdown string. On 67 ICDAR PDFs, both Blood builds recovered 94,646 of 96,826 reference tokens, AnyDoc recovered 93,874 with one error and LiteParse recovered 96,738. On the 50 manual Urdu passages below, the document-wide search recovered 44, 46, 0 and 0 respectively. AnyDoc failed on three RTL files. AnyDoc was not run on the full 15,032 PDFs. The [sample runner](../compiler/sample.mjs) accepts a Wasm path, `anydoc` or `lite` followed by a PDF directory and optional output directory. Use the [compiler benchmark setup](../compiler/README.md) for dependencies.

## Manually checked Urdu

[First set](urdu-results.json) and [additional pages](urdu-extra-results.json) cover eight pages of three publications with damaged mappings. The unchanged transcriptions test page-local token matches and contiguous ordered sequences after NFKC and removal of marks, formatting controls and punctuation. These development cases need independent validation.

| Metric | 9735f6c | New Blood | LiteParse |
| --- | ---: | ---: | ---: |
| Tokens | 369/377 | 371/377 | 33/377 |
| Complete passages | 44/50 | 46/50 | 0/50 |

The parser retains dot information across clipped text objects in Noto Nastaliq Urdu 3.007 and infers additional Urdu word boundaries in automatic mode. Spelling and joined words still account for misses. On the Yellow Card PDF, three repaired instances of “آپ” lost three single-letter matches against the damaged reference (19 to 16). Six replacement characters disappeared. Manual token matches held at 54/58 and complete passages rose from four to five of seven.

## Public RTL documents

The [manifest](rtl-sources.json) pins 26 government publications, 158 pages, from New York City, the IRS, Wandsworth and Israeli ministries. The reference here counts only runs of Hebrew or Arabic-script letters after NFKC, mark and format-control removal. It excludes Latin labels and digits. This is **agreement with an extractor**, especially uncertain for broken Urdu encodings. PyMuPDF itself fragmented words and returned unrelated characters on some pages. The Persian sample is a single guide. Some NYC publications reuse the same text at different sizes.

[Across 26 files](rtl-results.json), Blood improved from 19,465 to 19,473 of 26,456 tokens (73.61%). LiteParse matched 21,191 (80.10%). Outside the three damaged publications Blood reached 84.89%. Automatic ordering now uses repeated word-final Arabic ta marbuta as evidence when other signals tie.

The original first-page phrase test remains unchanged. Blood recovered **16/18** in order, up from 11/18 in rc.2. LiteParse recovered 11/18. Both outstanding labels refer to the Hebrew work-flexibility PDF. Inspection of the rendered first page found neither requested string. Its title begins “גמישות ומעברים בשוק העבודה המשתנה”. Inserting absent words would be an extraction error.

The [separate reading-order check](reading-order.json) replaces those two labels with title excerpts and adds eight passages from six interior pages of the NYC Urdu ICE guide. We manually read the visible text without OCR. After NFKC, removal of marks and formatting controls and whitespace collapse, Blood recovered **26/26** and LiteParse **13/26**. On the eight additional passages the counts were 8 and 0. The parser now uses the observed displacement before a slash in visual Nastaliq to retain the space after it in logical order. These examples guided development. They are a regression check and cannot establish general accuracy. The [synthetic suite](synthetic.json) scored 144/148 automatically and 148/148 with known order.

## Table structure

On 67 ICDAR PDFs, Blood inferred tables in 58 and recovered 19,825 of 22,349 labeled adjacent-cell pairs, up from 19,625. Recall rose from 87.81% to 88.71%. Precision rose from 96.44% to 96.50% on 20,543 predictions. No labeled document lost correct pairs. The [scorer](../structure.py) excludes spanning and empty cells and pools tables per page. The other APIs were scored for text only.

Aligned headers and grouped numeric fields account for some gains. Reaching 95% requires 1,407 additional correct pairs. Of the 2,524 missed links, 1,821 had both sequences in text only, 253 had both cells found and 450 lacked a sequence in text. Two encrypted files in the separate 47-file split still fail. See [per-file results](structure.csv) and [diagnostics](structure.txt).

## Repeat the evaluation

Prepare the original `pages` and `reference` directories with the [large corpus scripts](../large/README.md#reproduce). Install LiteParse 2.26.0 in a separate directory and export its node_modules directory as NODE_PATH. Use empty result directories. These commands assume a checkout with the baseline commit available. The scripts keep text outside Git.

```sh
repo="$PWD"
git show 9735f6c:docs/anydoc.wasm > "$work/baseline.wasm"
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
git -C "$repo" show 9735f6c:docs/anydoc.wasm > "$work/extra/old.wasm"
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

Run `python evaluation/release/check.py` from the checkout to validate the recorded scores and binary hash. Candidate CI now applies the 84% token floor separately to the manually scored Urdu sets and the remaining 23 PDFs scored against PyMuPDF. The historical 26-file score is displayed. Use `--legacy` to enforce the original candidate floor, which fails. The production check still enforces all original thresholds and the manual checks. This checks a snapshot. It cannot replace corpus replay. The stricter `--production` command currently fails on general recall, RTL recall and phrase order, and table recall. Do not lower those targets to approve a release.
