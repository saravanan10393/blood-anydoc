# Blood AnyDoc benchmarks

[![Document quality and warm Wasm timings by format for Markkit, AnyDoc and Blood AnyDoc](evaluation/agentdoc/benchmark.png)](evaluation/agentdoc/benchmark.png)

The [AgentDocBench report](evaluation/agentdoc/README.md) covers 52 quality samples, 20 digital PDFs timed in rotating order and a separate set of small fixtures. Only 23 of 57 fixtures ran on all three published Wasm builds. The [production assessment](evaluation/release/README.md) measures general text recovery, RTL reading order and neighboring table cells on larger datasets.

## Historical comparison with Firecrawl AnyDoc

This timing snapshot is from commit [d775789](https://github.com/saravanan10393/blood-anydoc/tree/d775789), before page-level PDF extraction was added. See [LiteParse comparison](LITEPARSE.md) for PDF text quality.

Both implementations run from Wasm on Node.js 24.22.3, Linux x64, AMD EPYC 7763. The reference is @firecrawl/anydoc-wasm 0.2.5 from package-lock.json. Blood uses 0.0.27 with optimization level 3 and full LTO. The benchmarked Blood module is 553211 bytes with zero imports.

## Correctness first

Of 56 ordinary fixtures, the reference rejects the mixed and scanned PDFs with needsOcr. Blood extracts partial text from the mixed file and refuses the scanned one. Of the remaining 54 files Blood returns nonblank output for 54 and matches exactly on 13. The other 41 can differ in content or formatting. See [per-format counts](compatibility.txt).

The table includes those 13 matches and one synthetic CSV. The CSV repeats Widget,123,London on 10,000 rows below one header. A ratio above one favors Blood for that case. All times are microseconds per conversion.

| File | Bytes | Rust µs | Blood µs | Rust / Blood |
| --- | ---: | ---: | ---: | ---: |
| handmade-quoted.csv | 66 | 339.41 | 14.58 | 23.28x |
| handmade-semicolon.csv | 30 | 401.85 | 10.56 | 38.07x |
| handmade-utf16.csv | 62 | 679.48 | 26.30 | 25.83x |
| sheet.csv | 210 | 593.01 | 22.74 | 26.07x |
| handmade-manyrefs.docx | 1594 | 910.83 | 115.23 | 7.90x |
| handmade-outline.docx | 1413 | 610.70 | 153.86 | 3.97x |
| handmade-strict.docx | 1635 | 118.68 | 26.77 | 4.43x |
| handmade-altpath.pptx | 1643 | 121.87 | 36.39 | 3.35x |
| handmade-strict.pptx | 1709 | 151.61 | 31.89 | 4.75x |
| handmade-merged.xlsx | 1686 | 160.78 | 48.89 | 3.29x |
| handmade-manifestcomment.odt | 717 | 36.05 | 7.98 | 4.52x |
| sheet.ods | 16142 | 1057.92 | 98.23 | 10.77x |
| handmade-cyrillic.doc | 5632 | 47.71 | 5.17 | 9.24x |
| 10000-rows.csv | 180023 | 39906.10 | 2254.97 | 17.70x |

## Method and scope

[The harness](tests/compare.mjs) initializes each module once, reads files outside the timed section, and compares the returned strings before timing. Both sides use the public synchronous byte-to-string adapter with a format hint. The test includes input transfer, conversion, allocation, and string decoding. It excludes detection, initialization, disk I/O, rendering and OCR. Each batch runs between 2 and 300 conversions, based on one million divided by input size in bytes. The order alternates between batches. Two warmup batches precede eleven measured batches per engine. Each column is the median of the per-operation batch times. Ratios use the unrounded medians.

Small files are sensitive to adapter and allocator costs. The current port performs fewer operations and has limited fidelity. These selected cases cannot establish an overall speedup, isolate the effect of the language, or predict timings for arbitrary documents. The interactive chart displays this recorded run. Conversion times in the studio are single browser calls and can differ substantially.

## Reproduce

Use a clean checkout and Node 20 or newer. The checked-in binary is ready to run.

```sh
npm ci --ignore-scripts
npm test
node tests/compare.mjs
node tests/compare.mjs tests --bench
```

[Raw timings](benchmark.txt) · [Build and API guide](DEVELOPERS.md)
