# AgentDocBench comparison

On the 20 digital PDFs, Blood AnyDoc rose from **0.7330 to 0.9031** with automatic layout on both builds. Each document held or improved its aggregate score. The candidate passed [Shift Labs Markit](https://github.com/shift-labs-ai/markit) on this set. [Everruns Markkit](https://github.com/everruns/markkit), the separate project in the screenshot, still leads on text, sentences and table cells. Examples from this development benchmark informed the implementation.

## PDF quality

| Engine | All 23 | Digital 20 | Text F1 | Sentences | Order | Table cell F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blood b892b1d raw | .5740 | .6601 | .9181 | .7179 | .9174 | .0006 |
| Blood b892b1d auto | .6374 | .7330 | .9181 | .6929 | .9174 | .3524 |
| Blood candidate auto | .7853 | .9031 | .9693 | .8917 | .9729 | .7632 |
| Firecrawl AnyDoc 0.2.5 | .6172 | .7098 | .9749 | .8955 | .9527 | .7085 |
| Shift Labs Markit 0.8.1 | .7690 | .8843 | .9639 | .9067 | .9687 | .6681 |
| Everruns Markkit 0.4.0 | .8048 | .9255 | .9828 | .9461 | .9392 | .8177 |

All 23 includes three scans scored zero without OCR. The maximum under that assumption is 20/23. Component means use digital documents with that label, including 18 with tables. The candidate scores .6055 overall with raw extraction. PDF Markdown now defaults to auto. Use raw when you need the previous layout behavior.

[Candidate scores](scores.json) came from the Blood Wasm replay. [Comparison scores](comparison.csv) reuse the same files and scorer from the earlier run. Blood and auto in that CSV mean b892b1d raw and auto. Markkit quality used its native Python binding with OCR disabled. The other tools used Wasm. Versions differ from the screenshot.

The engine now fills gaps in partial Unicode maps from font encodings, tracks page coordinates across text objects and checks repeated column positions before inserting empty cells. It joins broken words when the same spelling appears intact. The borderless invoice reached 1.0. Taiwanese CPI and NASA slides still scored .435 and .455 on table cells. The CRS report recovered three of seven sentences. Digital quality remains below .95, table F1 below .85, sentences below .95 and text F1 below .99. See the [larger evaluation](../release/README.md) for separate adjacency and RTL metrics.

## Office quality

| Format | Blood b892b1d | Candidate | AnyDoc | Markkit |
| --- | ---: | ---: | ---: | ---: |
| XLS | .5059 | 1.0000 | .9667 | 1.0000 |
| DOC | .7473 | .9973 | .9989 | .9989 |
| RTF | .7484 | .9984 | .9991 | .9984 |
| PPTX | .9534 | .9909 | .9869 | .9947 |
| ODP | .9596 | .9971 | .9917 | .9920 |
| PPT | .7471 | .7471 | .7472 | .7419 |

The remaining candidate means were DOCX .9991, ODT .9976, EPUB .9906 and XLSX, ODS and CSV 1.0000. Each non-PDF format has only two or three files. Legacy variants are LibreOffice exports of the Office originals. Several formats share source content. DOC and RTF share a row and cell writer. XLS now reads packed numeric cells. Legacy PPT still extracts slide text without recovering the labeled tables. Preserving a named single worksheet changed one XLSX fixture from byte-identical to different against AnyDoc.

## Warm Wasm timing

Median milliseconds per PDF across 80 timed calls per engine, resident bytes in Node 22.24.0, rotating engine order, one warmup pass and four measured passes. [Recorded calls](timings.csv) include round zero for inspection. These are published dependency builds on a shared host. The screenshot used small fixtures and an optimized Markkit build.

| API | b892b1d | Candidate |
| --- | ---: | ---: |
| Raw Markdown | 7.38 | 6.65 |
| Automatic Markdown | 9.85 | 11.58 |

Shift Labs Markit took 19.68 ms and Everruns Markkit took 183.41 ms. Automatic layout cost about 18% more than the previous automatic mode in this run. The new default cost about 57% more than the previous raw default. Compare modes explicitly. Raw timing varied between runs.

## Reproduce

Use Linux, LibreOffice, Node and a Python virtual environment. From the Blood checkout run the following. The scorer downloads public fixtures and creates legacy exports in a temporary directory.

```sh
repo=$PWD
work=$(mktemp -d)
git clone https://github.com/everruns/markkit "$work/mk"
git -C "$work/mk" checkout 7c56b66417adf43cacc042b6a58440572b2c0626
python -m pip install --require-hashes -r "$work/mk/scripts/public_benchmarks/requirements.txt"
python evaluation/agentdoc/check.py "$work/mk"
git show b892b1d:docs/anydoc.wasm > "$work/baseline.wasm"
cd "$work"
npm install --ignore-scripts @shiftlabs/markit-wasm@0.8.1 @everruns/markkit-wasm@0.4.0
node "$repo/evaluation/agentdoc/timing.mjs" mk/target/public-benchmarks/manifest-pr.json baseline.wasm > timings.csv
```

CI checks each document score, allows .005 variation for LibreOffice exports and enforces the decimal 1 MB Wasm limit. Review per-document changes before deliberately updating the snapshot with `--record`. The scorer and timing dependencies are evaluation-only.
