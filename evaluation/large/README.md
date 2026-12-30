# Large PDF comparison without OCR

**10,032 source PDFs, 11,966 pages.** Blood returned nonempty text on 9,793 documents. The final build produced 184 empty results and 55 errors. LiteParse returned 9,844 nonempty results and 188 empty results. Empty pages include graphics and intentionally blank pages. Text in the output does not guarantee usable decoding.

| Source dataset | PDFs | Blood token recall | LiteParse token recall | Both nonempty with reference | Blood median ms | LiteParse median ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| DocLayNet | 10,000 | 90.37% | 98.45% | 9,758 | 1.27 | 30.00 |
| DocBank source papers | 10 | 94.29% | 95.90% | 10 | 42.91 | 600.46 |
| FinTabNet.c source reports | 9 | 91.79% | 99.68% | 9 | 211.20 | 5,231.07 |
| GovReport GAO | 4 | 77.57% | 99.92% | 3 | 41.89 | 1,768.04 |
| PubTables-1M source papers | 9 | 96.85% | 99.38% | 9 | 119.77 | 328.38 |
| **All original inputs** | **10,032** | **90.55%** | **98.62%** | **9,789** | **1.28** | **30.11** |

[Per-file metrics and source checksums](per-file.csv) include errors, empty outputs and the original paired run. Timings are local observations, with one timed parse per file. The final Blood retest and LiteParse measurement ran separately on a shared host. Output details, process reuse and contention varied. These numbers do not establish an end-to-end speedup at equivalent quality. One GovReport file failed strict Blood parsing due to a partial CID. The three successful timings exclude it.

## Table annotations

On the annotated FinTabNet.c pages Blood matched **473/502** nonempty cell texts and LiteParse matched **443/502**. On PubTables-1M the counts were **750/819** and **773/819**. The score checks a cell's contiguous normalized token sequence anywhere on the correct page, capped by multiplicity. It ignores punctuation, placement and spanning cells' geometry. It is not a structural metric. PubTables-1M includes the annotations used with Table Transformer (TATR). We did not run the TATR model or its official GriTS benchmark. Use the separate [ICDAR adjacency evaluation](../RELEASE.md) for structural evidence.

## Inputs and methodology

- The first 10,000 PDF entries in IBM's [DocLayNet extra archive](https://github.com/DS4SD/DocLayNet) in ZIP order were used. CRCs are checked. This is a convenience sample.
- [Source URLs and hashes](sources.json) identify source publications corresponding to the first accessible annotation records. DocBank arXiv identifiers came from the first 2 MiB of [DocBank text annotations](https://huggingface.co/datasets/liminghao1630/DocBank). The four GAO report IDs came from the [GovReport GAO test JSONL](https://huggingface.co/datasets/launch/gov_report). Source editions can differ from the annotation release.
- [FinTabNet.c](https://huggingface.co/datasets/bsmock/FinTabNet.c) uses the one-based page number in the annotation filename. [PubTables-1M](https://huggingface.co/datasets/bsmock/pubtables-1m) uses pdf_page_index. The samples mix train, validation and test annotations. Whole documents were parsed, including unannotated pages. These are not official leaderboard results.
- [OmniDocBench](https://huggingface.co/datasets/opendatalab/OmniDocBench) distributes page images and annotations. Without OCR there is no original text layer to read. A separate **synthetic** check laid out English annotation text and LaTeX in plain ASCII PDFs. Blood's first build recovered 12,778/12,778 tokens versus LiteParse's 12,776/12,778 on 20 replays. This says nothing about recognition of the original images or their layout and is excluded from every source total.
- PyMuPDF 1.26.6 native page text supplies a proxy reference. Count NFKC case-folded alphanumeric tokens with repetitions, intersect counts within corresponding pages and sum across files. Empty and failed results receive zero matched tokens. This metric does not penalize extra output or assess order, tables, precision, rendering or equation semantics. PyMuPDF can also be wrong.
- Node 24.22.3 on Linux x86-64. Both parsers receive resident PDF bytes. LiteParse 2.26.0 uses JSON output with ocrEnabled false. Blood uses pdfPages with raw layout. The initial run alternated engine order after warming up. DocLayNet entries 200–9,999 ran in two shards. The initial Blood build (aea0fe2, column prefix blood_) had 172 errors. On 9,641 shared DocLayNet successes its median was 1.19 ms versus 29.84 ms for LiteParse. We investigated failures and changed decoding. The current_ columns retest the updated Blood artifact in batches of 100 on original PDFs. Treat this as development data. **No untouched release accuracy claim is made.**
- The release Wasm SHA-256 is `392d7cb69306e381b7da548ff16a2b59b58e9d436a6960b960cfc185127fa479`. Parsing stays in Blood. Node runs the engines and Python collects data and scores the outputs.

## Reproduce

Use a fresh scratch directory with several GiB free, curl, Node 24, Python 3 and a full checkout. Scripts cache local results. Source archives require HTTP range support. Review the individual licenses before reuse. The checked-in CSV contains counts, hashes and times only.

```sh
repo=$PWD
scripts=$repo/evaluation/large
work=$(mktemp -d)
git show aea0fe2:docs/anydoc.wasm > "$work/paired.wasm"
cd "$work"
python3 -m venv env
. env/bin/activate
python -m pip install PyMuPDF==1.26.6
npm install --prefix "$work" @llamaindex/liteparse@2.26.0
export NODE_PATH="$work/node_modules" PAIRED_WASM="$work/paired.wasm"
python "$scripts/download.py"
python "$scripts/omni.py"
python "$scripts/reference.py"
node "$scripts/paired.mjs"
EXTENDED=1 SHARDS=2 SHARD=0 node "$scripts/paired.mjs" &
first=$!
EXTENDED=1 SHARDS=2 SHARD=1 node "$scripts/paired.mjs"
wait "$first"
mkdir current
(cd current && ln -s ../pages pages && python "$scripts/sweep.py" blood)
python "$scripts/score.py"
```
