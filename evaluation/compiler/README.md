# Blood 0.0.28 upgrade

Both builds produced **the same 992,985 bytes** (392,231 gzip level 9, zero Wasm imports). SHA-256 for both is `aa6b1a682d1d5e8a91d258fe269137f9bf21e16785368166142e6da9b77a7ab2`. The compiler pin changes. The Blood implementation and vendored source stay fixed. No OCR ran. Differences in timings or resident memory between identical binaries reflect run variation. The compiler upgrade passes the regression check. The existing [production accuracy gaps](../release/README.md) remain.

Built from dc03e2e with only the workspace toolchain pin changed for the candidate. Linux x64, LLVM 19.1.7, Node 24.22.3, shared CPU. Both releases used the flags in build.sh. Benchmark dependencies are external to the Blood engine.

## General PDFs

15,032 distinct PDFs, 16,966 pages. One warmup per process and one timed call per file. Medians use the 14,754 common nonempty successes with reference tokens. The default Node runs overlapped, with two shards for LiteParse and one for each Blood build. These workloads include different output processing. Timing ratios do not measure compiler gains.

| API | Median ms | Token recall | Token precision | Errors / empty |
| --- | ---: | ---: | ---: | ---: |
| Blood 0.0.27 raw pages | 1.0886 | 97.959% | 96.307% | 0 / 271 |
| Blood 0.0.28 raw pages | 1.0069 | 97.959% | 96.307% | 0 / 271 |
| LiteParse 2.26.0 JSON | 25.0525 | 98.604% | 97.310% | 0 / 276 |

The two Blood runs returned identical page text on all 15,032 PDFs.

## Four-engine check

100 DocLayNet PDFs, every 150th index from 0 to 14,850. Node's optimizing Wasm compiler ran out of memory during Rust AnyDoc runs, including after emitting results. We discarded those runs and repeated the comparison with `node --liftoff-only` for **all four** engines. This separate test disables optimizing Wasm compilation. LiteParse uses native code. An engine process ran once per round, three rounds, one warmup each. Other workloads ran on the host. Timing is the median of three medians on 90 common nonempty successes. Memory is the median peak RSS of the entire Node process over 100 attempts, including the runtime and native allocations.

| API | Median ms | Peak MiB | Errors per 100 |
| --- | ---: | ---: | ---: |
| Blood 0.0.27 raw pages | 1.996 | 51.61 | 0 |
| Blood 0.0.28 raw pages | 2.020 | 51.37 | 0 |
| Firecrawl AnyDoc 0.2.5 Markdown | 21.110 | 106.74 | 10 |
| LiteParse 2.26.0 JSON | 18.614 | 102.99 | 0 |

Blood's trial medians ranged from 1.931 to 2.060 ms for the old build and 1.582 to 2.283 ms for the new build. Rust AnyDoc's Wasm was 6,698,015 bytes. See [the separate default-runtime Office and CSV results](office.txt) from npm run bench, restricted to identical Markdown outputs. The 10,000-row CSV took 3.341 ms in Blood and 52.792 ms in Rust AnyDoc.

## RTL and tables

| Check | Blood 0.0.27 | Blood 0.0.28 | AnyDoc | LiteParse |
| --- | ---: | ---: | ---: | ---: |
| RTL token overlap with PyMuPDF, 26 PDFs | 19,465/26,456 | 19,465/26,456 | — | 21,191/26,456 |
| Expanded page-specific reading order | 26/26 | 26/26 | — | 13/26 |
| Manual Urdu tokens, page-specific | 369/377 | 369/377 | — | 33/377 |
| Complete Urdu passages anywhere in source document | 44/50 | 44/50 | 0/50 | 0/50 |
| ICDAR document text tokens recovered, 96,826 total | 94,646 | 94,646 | 93,874 | 96,738 |
| Adjacent-cell recall | 87.81% | 87.81% | — | — |
| Adjacent-cell precision | 96.44% | 96.44% | — | — |

The 67 labeled ICDAR PDFs yielded 19,625 correct pairs out of 22,349 expected and 20,349 predicted. Both Blood builds returned identical layout JSON across all 141 files including the two additional splits. Two encrypted holdout PDFs still fail. Document token overlap cannot establish table structure. Neither comparator API supplied the page-local grids used by this scorer. AnyDoc returns a single Markdown string, so page-specific results are unavailable. Its baseline-mode run returned errors for three RTL files and one ICDAR file, scored as empty. The Blood and LiteParse page-specific Urdu passage scores also equal 44/50 and 0/50. PyMuPDF agreement is unreliable on broken Urdu mappings. The manual passages are a small targeted set.

## Reproduce

[General PDF counts and timings](scores.csv.gz) use baseline for 0.0.27 and blood for 0.0.28. [Four-engine sample trials](sample.json.gz) contain hashes, status, memory and timings. Both files are gzip compressed.

Use the [release instructions](../release/README.md) for fixture preparation, references and scorers. Keep private sources and extracted text outside Git. Save the two builds as old.wasm and new.wasm in a work directory. Put the 10,032 and 5,000 file sets under run/base and run/extra respectively, with pages and reference in each. Run evaluation/large/release.mjs in each folder with WASM pointing to old.wasm for baseline, new.wasm for blood, then lite with NODE_PATH pointing at LiteParse 2.26.0's node_modules. Set SHARDS=2 and launch SHARD=0 and SHARD=1 for lite. Run evaluation/large/release_score.py report in each folder. Repeat extraction in run/rtl and use baseline as previous for urdu.py. Run evaluation/layout.mjs with the corresponding WASM and evaluation/structure.py in run/old and run/new on the same three prepared splits.

From the checkout, set work to the absolute work directory and populate run/s100 with the 100 files described above. Use the following commands with Node 24 and PyMuPDF installed.

```sh
for n in 1 2 3; do
  for key in old new anydoc lite; do
    arg=$key
    case $key in old|new) arg="$work/$key.wasm" ;; esac
    node --liftoff-only evaluation/compiler/sample.mjs "$arg" "$work/run/s100" > "$work/$key-safe-$n.json"
  done
done
for key in anydoc lite; do
  node --liftoff-only evaluation/compiler/sample.mjs "$key" "$work/run/new/data" "$work/run/new/$key" > "$work/$key-table.json"
done
node --liftoff-only evaluation/compiler/sample.mjs anydoc "$work/run/rtl/pages" "$work/run/rtl/anydoc" > "$work/anydoc-safe-rtl.json"
python evaluation/compiler/report.py "$work" sample corpus
python evaluation/compiler/documents.py "$work"
```
