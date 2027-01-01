# AgentDocBench comparison

On 20 digital PDFs, Blood AnyDoc scored **0.9332** against **0.9255** for [Everruns Markkit](https://github.com/everruns/markkit) 0.4.0 in both native and Wasm builds. Blood won nine documents, Markkit won ten and one tied. The gap is small and these examples informed development. Blood had higher mean sentence recovery and reading order. Markkit had higher text and table cell F1. [Shift Labs Markit](https://github.com/shift-labs-ai/markit) is a different project.

## PDF quality

| Engine | All 23 | Digital 20 | Text F1 | Sentences | Order | Table cell F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blood b892b1d raw | .5740 | .6601 | .9181 | .7179 | .9174 | .0006 |
| Blood b892b1d auto | .6374 | .7330 | .9181 | .6929 | .9174 | .3524 |
| Blood fb6d217 auto | .7853 | .9031 | .9693 | .8917 | .9729 | .7632 |
| Blood candidate auto | .8115 | .9332 | .9783 | .9560 | .9729 | .8083 |
| Firecrawl AnyDoc 0.2.5 | .6172 | .7098 | .9749 | .8955 | .9527 | .7085 |
| Shift Labs Markit 0.8.1 | .7690 | .8843 | .9639 | .9067 | .9687 | .6681 |
| Everruns Markkit 0.4.0 | .8048 | .9255 | .9828 | .9461 | .9392 | .8177 |

All 23 includes three scans scored zero without OCR. The maximum under that assumption is 20/23. Component means use digital documents with that label, including 18 with tables. The candidate scores .6076 overall with raw extraction. PDF Markdown now defaults to auto. Use raw when you need the previous layout behavior.

[Candidate scores](scores.json) cover both Markdown modes. Compared with 5475fc5, six digital PDFs improved in automatic mode and no digital document score fell. The new reader uses TeX Cork glyph mappings and tracks the position of raised and lowered text. [Paired scores](paired.csv) use the warm-up outputs from the exact Wasm builds timed below, plus fresh native Markkit output with OCR disabled. [Earlier comparison](comparison.csv) provides the b892b1d, AnyDoc and Shift Labs figures. Versions differ from the screenshot.

The reader checks column positions and baseline returns to identify stacked titles, preserves grouped thousands and distinguishes narrow prose fragments from numeric columns. It checks proposed word joins against independent spellings and fragment frequency within the document. Taiwanese CPI and NASA slides still scored .520 and .455 on table cells. Digital document quality remains below .95, table F1 below .85 and text F1 below .99. Sentences exceeded .95. See the [larger evaluation](../release/README.md) for separate adjacency and RTL metrics.

## Office quality

| Format | Blood b892b1d | Candidate | AnyDoc | Markkit |
| --- | ---: | ---: | ---: | ---: |
| XLS | .5059 | 1.0000 | .9667 | 1.0000 |
| DOC | .7473 | .9973 | .9989 | .9989 |
| RTF | .7484 | .9984 | .9991 | .9984 |
| PPTX | .9534 | .9909 | .9869 | .9947 |
| ODP | .9596 | .9971 | .9917 | .9920 |
| PPT | .7471 | .9971 | .7472 | .7419 |

The remaining candidate means were DOCX .9991, ODT .9976, EPUB .9906 and XLSX, ODS and CSV 1.0000. Each non-PDF format has only two or three files. Legacy variants are LibreOffice exports of the Office originals. Several formats share source content. DOC and RTF share a row and cell writer. XLS now reads packed numeric cells. Legacy PPT uses shared cell formatting after verifying the boxes form a rectangular grid. XLSX keeps descriptive sheet names and avoids duplicating a title already in the first cell. The original byte-identical fixture count is restored.

## Warm Wasm timing

The [timing replay](timings.csv) measured 140 calls per engine using resident bytes in one Node 22.24.0 process. Engine order rotated across documents and rounds. Round zero warmed the modules. For each file, every engine ran once in each position across seven measured rounds. The samples include text conversion and Markdown output. Startup and disk I/O are excluded.

| Engine | Median ms per digital PDF |
| --- | ---: |
| Blood b892b1d raw (previous default) | 5.968 |
| Blood b892b1d auto | 9.240 |
| Blood fb6d217 auto | 11.551 |
| Blood candidate raw | 5.501 |
| Blood candidate auto (new default) | 7.989 |
| Shift Labs Markit 0.8.1 | 19.470 |
| Everruns Markkit 0.4.0 | 187.217 |

The default changed from raw to automatic Markdown. The new default took **33.9% longer** than b892b1d raw on this replay. Comparing the same modes, automatic layout took 13.5% less time and raw extraction took 7.8% less. The previous replay measured a 38.5% default penalty. Shared hardware and separate runs limit conclusions about the change. Automatic layout beat b892b1d auto on 15 of 20 file medians, b892b1d raw on two, and Markkit on all 20. It took 30.8% less median time than fb6d217 auto. The graphics reader now delays numeric conversion until it sees a transform operator. The layout pass skips grid analysis on rows without table evidence.

The reader caches resolved font identifiers by resource dictionary and exact short name, including inside nested forms. It copies prose around table regions in spans and keeps the full row analysis for pages with gutters. These changes avoid repeated resource lookups and line scans. The PDF decoder uses standard font widths for adjacent isolated Latin letters in Times-Roman and Helvetica when explicit widths are absent.

### Fixture timing

![Quality and time per call for 13 formats](benchmark.png)

The [Everruns harness results](fixtures.json) contain 57 fixtures. On the 23 timed by all three engines, the geometric means were 38.94 μs for Blood, 233.38 μs for Markkit and 301.08 μs for AnyDoc. On the 24 shared by Blood and Markkit alone the means were 38.18 and 231.97 μs. Only text.pdf counts toward three-way PDF timing. The mixed PDF needed OCR in AnyDoc, and no engine returned a timing on the scanned PDF. Several features are disabled in the published Markkit Wasm. The chart uses two-way timings where Markkit is unavailable and excludes XLSB from the format rows because it lacks a corresponding quality benchmark. Output lengths vary by engine.

Regenerate the chart with Matplotlib using `python evaluation/agentdoc/chart.py`. The reference screenshot used a different fixture set and an optimized Markkit build. These timing estimates cannot be compared directly with its numbers.

## Reproduce

Use Linux, LibreOffice, Node 22.24.0 and a Python virtual environment. Install the repository test dependencies first with `npm ci --ignore-scripts`. From the Blood checkout run the following. The scorer downloads public fixtures and creates legacy exports in a temporary directory.

```sh
repo=$PWD
work=$(mktemp -d)
git clone https://github.com/everruns/markkit "$work/mk"
git -C "$work/mk" checkout 7c56b66417adf43cacc042b6a58440572b2c0626
python -m pip install --require-hashes -r "$work/mk/scripts/public_benchmarks/requirements.txt"
python evaluation/agentdoc/check.py "$work/mk"
git show b892b1d:docs/anydoc.wasm > "$work/baseline.wasm"
git show fb6d217:docs/anydoc.wasm > "$work/prior.wasm"
python -m pip install markkit==0.4.0
mkdir "$work/outputs"
cd "$work"
npm install --ignore-scripts @shiftlabs/markit-wasm@0.8.1 @everruns/markkit-wasm@0.4.0
node "$repo/evaluation/agentdoc/timing.mjs" mk/target/public-benchmarks/manifest-pr.json baseline.wasm prior.wasm outputs > timings.csv
python "$repo/evaluation/agentdoc/paired.py" mk outputs > paired.csv
node mk/scripts/compare_blood_anydoc.mjs --blood "$repo" --anydoc "$repo/node_modules/@firecrawl/anydoc-wasm" --markkit markkit=node_modules/@everruns/markkit-wasm --json fixtures.json
```

The timing harness writes the SHA-256 hashes of the three Blood builds and the exact CSV to `outputs/timings.json`. Copy that file with `timings.csv` and `paired.csv` into this directory when updating evidence. The initial hashes were reconstructed from the retained files for 2df5333. CI validates this snapshot and compares median time ratios against the slower observed ratio for each comparison over two runs of that identical build. The fixed limits are approximately 1.338644 for default versus previous raw, 0.942322 for automatic versus previous automatic and 0.921759 for raw versus previous raw. The [independent replay](repeat/timings.csv) measured 8.053 ms automatic and 4.765 ms raw against 8.546 ms automatic and 6.056 ms raw on b892b1d. Check it with `python evaluation/agentdoc/summary.py --repeat`. Refresh both sets of timings for a new binary. The chart uses the separate fixture benchmark. These ratios normalize against the same host and run. Shared-host timing remains noisy. Investigate changes with repeated paired runs before attributing them to code.

CI checks each document score, allows .005 variation for LibreOffice exports and enforces the decimal 1 MB Wasm limit. Review per-document changes before deliberately updating the snapshot with `--record`. The scorer and timing dependencies are evaluation-only.

Run `python evaluation/agentdoc/summary.py` to check recorded quality and timing consistency. The timing CSV uses `prior` for fb6d217, `old` and `oldraw` for b892b1d, and `auto` and `blood` for candidate auto and raw. The optional `--release` speed check flags slower medians against earlier versions and defaults. It fails for the changed default against b892b1d raw. Use the separate production check in the [release assessment](../release/README.md) for accuracy.
