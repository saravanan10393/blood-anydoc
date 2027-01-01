# AgentDocBench comparison

On 20 digital PDFs, Blood AnyDoc scored **0.9308** against **0.9255** for [Everruns Markkit](https://github.com/everruns/markkit) 0.4.0 in both native and Wasm builds. Blood won eight documents, Markkit won eleven and one tied. The gap is small and these examples informed development. Blood had higher mean sentence recovery and reading order. Markkit had higher text and table cell F1. [Shift Labs Markit](https://github.com/shift-labs-ai/markit) is a different project.

## PDF quality

| Engine | All 23 | Digital 20 | Text F1 | Sentences | Order | Table cell F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Blood b892b1d raw | .5740 | .6601 | .9181 | .7179 | .9174 | .0006 |
| Blood b892b1d auto | .6374 | .7330 | .9181 | .6929 | .9174 | .3524 |
| Blood fb6d217 auto | .7853 | .9031 | .9693 | .8917 | .9729 | .7632 |
| Blood candidate auto | .8094 | .9308 | .9704 | .9560 | .9729 | .8083 |
| Firecrawl AnyDoc 0.2.5 | .6172 | .7098 | .9749 | .8955 | .9527 | .7085 |
| Shift Labs Markit 0.8.1 | .7690 | .8843 | .9639 | .9067 | .9687 | .6681 |
| Everruns Markkit 0.4.0 | .8048 | .9255 | .9828 | .9461 | .9392 | .8177 |

All 23 includes three scans scored zero without OCR. The maximum under that assumption is 20/23. Component means use digital documents with that label, including 18 with tables. The candidate scores .6055 overall with raw extraction. PDF Markdown now defaults to auto. Use raw when you need the previous layout behavior.

[Candidate scores](scores.json) cover both Markdown modes. Across the 52 documents, 10 digital PDFs and two legacy presentations improved over fb6d217. No individual metric decreased. [Paired scores](paired.csv) use the warm-up outputs from the exact Wasm builds timed below, plus fresh native Markkit output with OCR disabled. [Earlier comparison](comparison.csv) provides the b892b1d, AnyDoc and Shift Labs figures. Versions differ from the screenshot.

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
| Blood b892b1d raw (previous default) | 5.976 |
| Blood b892b1d auto | 8.576 |
| Blood fb6d217 auto | 11.077 |
| Blood candidate raw | 4.875 |
| Blood candidate auto (new default) | 8.277 |
| Shift Labs Markit 0.8.1 | 17.226 |
| Everruns Markkit 0.4.0 | 164.333 |

Automatic layout used 3.5% less median time than b892b1d auto and 25.3% less than fb6d217 auto. The previous f47d703 replay showed an 8.8% slowdown against b892b1d auto. This run used the same comparison protocol and fresh timings for every engine. The margin is small on shared hardware. Automatic layout beat b892b1d auto on 14 of 20 per-file medians and four of seven round medians. The default changed from raw to automatic Markdown and took 38.5% longer than b892b1d raw. Explicit raw extraction improved by 18.4%. Blood auto had a lower per-file median than Markkit on all 20 PDFs. The screenshot used small fixtures and a separate Markkit O3 build.

The reader caches resolved font identifiers by resource dictionary and exact short name, including inside nested forms. It copies prose around table regions in spans and keeps the full row analysis for pages with gutters. These changes avoid repeated resource lookups and line scans. The PDF decoder uses standard font widths for adjacent isolated Latin letters in Times-Roman and Helvetica when explicit widths are absent.

### Fixture timing

![Quality and time per call for 13 formats](benchmark.png)

The [Everruns harness results](fixtures.json) contain 57 fixtures. On the 23 timed by all three engines, the geometric means were 45.09 μs for Blood, 260.16 μs for Markkit and 336.52 μs for AnyDoc. On the 24 shared by Blood and Markkit alone the means were 43.07 and 256.38 μs. Only text.pdf counts toward three-way PDF timing. The mixed PDF needed OCR in AnyDoc, and no engine returned a timing on the scanned PDF. Several features are disabled in the published Markkit Wasm. The chart uses two-way timings where Markkit is unavailable and excludes XLSB from the format rows because it lacks a corresponding quality benchmark. Output lengths vary by engine.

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

CI checks each document score, allows .005 variation for LibreOffice exports and enforces the decimal 1 MB Wasm limit. Review per-document changes before deliberately updating the snapshot with `--record`. The scorer and timing dependencies are evaluation-only.

Run `python evaluation/agentdoc/summary.py` to check recorded quality and timing consistency. The timing CSV uses `prior` for fb6d217, `old` and `oldraw` for b892b1d, and `auto` and `blood` for candidate auto and raw. The optional `--release` speed check flags slower medians against earlier versions and defaults. It fails for the changed default against b892b1d raw. Use the separate production check in the [release assessment](../release/README.md) for accuracy.
