# Blood AnyDoc

[Live studio](https://saravanan10393.github.io/blood-anydoc/) · [27-second video](https://saravanan10393.github.io/blood-anydoc/demo.mp4) · [Quickstart](https://saravanan10393.github.io/blood-anydoc/#developers) · [Offline studio](docs/index.html) · [Developer guide](DEVELOPERS.md) · [Benchmarks](BENCHMARKS.md) · [Wasm binary](docs/anydoc.wasm)

Release candidate for a document-to-Markdown port of [Firecrawl AnyDoc](https://github.com/firecrawl/anydoc), following [BloodPDF](https://github.com/ilyasakin/bloodpdf)'s zero-import Wasm approach. The entire conversion engine and its ZIP, XML, CSV, and PDF dependencies are Blood. There is no Rust fallback. JavaScript handles file access, the Wasm ABI, UI and measurement. The Rust Wasm package is used only by tests and benchmarks.

**Partial compatibility.** Use on trusted test files and compare the output to the original before relying on it. Returning text does not establish fidelity. The structured API includes retrieval chunks, PDF geometry, JPEG references and a Python binding. OCR and encrypted PDF support are excluded. This is an independent port.

See the [current production assessment](evaluation/release/README.md) before deploying. On 15,032 PDFs with OCR disabled, Blood returned zero parser errors and 271 empty results. Token recall was 98.84% against 98.60% for LiteParse. Blood recovered 90.55% of adjacent-cell pairs on ICDAR, 375 of 377 manually transcribed Urdu tokens and 48 of 50 complete passages. Blood recovered all 26 passages in the expanded reading-order check. Historical RTL extractor agreement was 73.61%. Production accuracy targets remain open. The [developer guide](DEVELOPERS.md#layout-and-quality) covers table and column modes, glyph confidence, chart data, speaker notes, worker deadlines and memory limits.

PDF Markdown now uses automatic layout by default. Pass `layout: "raw"` to preserve the previous extraction mode. See the [52-document comparison](evaluation/agentdoc/README.md) for quality and timing results.

## Structured extraction

Use [document and batch APIs](DEVELOPERS.md#structured-documents) to build a searchable index. The [large corpus benchmark](evaluation/large/README.md) compares Blood and LiteParse with OCR disabled on over 10,000 source PDFs. Inspect the limitations before deploying.

```sh
node cli.mjs tests/pdf/text.pdf --document --words 128
```

## Right-to-left text

Extract logical Arabic, Hebrew, Persian and Urdu text from PDF text layers. Use **Auto RTL** in the [studio](https://saravanan10393.github.io/blood-anydoc/), or run the following command.

```sh
node cli.mjs input.pdf --document --rtl auto
```

Inspect `rtlOrderUncertain` and `rtlPageInference` before indexing. For a known visual-order PDF, specify `--rtl visual-rtl` or `--rtl visual-ltr` according to the paragraph direction. [Source-order options](DEVELOPERS.md#right-to-left-text) · [Real-world RTL benchmark](evaluation/release/README.md#public-rtl-documents) · [Synthetic RTL cases](evaluation/RTL.md)

## PDF pages and reading accuracy

Get the text, page number, dimensions and text availability for individual pages. In the [studio](https://saravanan10393.github.io/blood-anydoc/) try **Mixed PDF → Page JSON**. In a checkout run either command below.

```sh
node cli.mjs tests/pdf/handmade-mixed.pdf --json
node cli.mjs tests/pdf/text.pdf --pages 1-2
```

The parser now joins adjacent text on a shared baseline across font changes. See the [LiteParse comparison](LITEPARSE.md) and [page API](DEVELOPERS.md#per-page-pdf-text) for examples and limitations.

## What differs from AnyDoc Wasm 0.2.5?

- **Mixed PDFs.** On the two-page [mixed PDF](tests/pdf/handmade-mixed.pdf), the reference throws `needsOcr` for page 2. Blood returns page 1 and inserts a Markdown notice for page 2. This is partial extraction. Blank pages may also trigger a notice. Both Markdown converters reject the [fully scanned PDF](tests/pdf/handmade-scanned.pdf).
- **Excel identification.** The reference reports `xlsx` for all three Excel fixtures. Blood exposes `xls`, `xlsb` and `xlsx` individually so callers can route files by container type. The reference already reads all three formats.

These behaviors have [regression tests](tests/test.mjs). They do not imply better fidelity across formats.

## PDF quality and Wasm speed

[![Markkit, AnyDoc and Blood AnyDoc compared across 13 formats. Blood scored 0.8115 on 23 PDFs and averaged 38.9 microseconds on the 23 shared timing fixtures.](evaluation/agentdoc/benchmark.png)](evaluation/agentdoc/benchmark.png)

The two panels use different files. The PDF quality score includes three scans that scored zero with OCR disabled. The speed headline uses the geometric mean across the 23 of 57 fixtures that all three published Wasm builds processed. The PDF speed row covers one text file.

On a separate replay of **20 digital PDFs**, Blood averaged 0.9332 for document quality and Markkit averaged 0.9255. Markkit scored higher on 10 files, Blood on nine, and one tied. These examples informed development.

| Median time per digital PDF | [Previous release candidate](https://github.com/saravanan10393/blood-anydoc/tree/b892b1d) | Current candidate |
| --- | ---: | ---: |
| Raw extraction | 5.968 ms | 5.501 ms |
| Automatic layout | 9.240 ms | 7.989 ms |

The default changed from raw to automatic Markdown. The new default took **33.9% longer** than b892b1d raw on this replay. Comparing the same modes, automatic layout took 13.5% less time and raw extraction took 7.8% less. Use `layout: "raw"` for the previous behavior.

[Results and methodology](evaluation/agentdoc/README.md) · [Per-file scores](evaluation/agentdoc/paired.csv) · [Raw timings](evaluation/agentdoc/timings.csv) · [Production targets](evaluation/release/README.md)

### Historical benchmarks

[Blood 0.0.28 compiler comparison](evaluation/compiler/README.md) covers 15,032 PDFs, Wasm size, memory, RTL and table accuracy. The 0.0.27 and 0.0.28 builds are byte-identical.

The original benchmark build (d775789) returned text for all 54 reference-accepted files, with **13 exact Markdown matches**. Timings cover only those matches and one generated CSV. The test compares warmed Wasm modules on Node.js. Less processing in Blood can contribute to faster times.

| Input | AnyDoc Rust Wasm | Blood Wasm | Ratio |
| --- | ---: | ---: | ---: |
| 10,000-row CSV | 39.906 ms | 2.255 ms | 17.70× |
| Strict DOCX | 118.68 µs | 26.77 µs | 4.43× |
| Merged XLSX | 160.78 µs | 48.89 µs | 3.29× |
| Sheet ODS | 1,057.92 µs | 98.23 µs | 10.77× |

[All results and reproduction instructions](BENCHMARKS.md)

## Run

The checkout includes a prebuilt docs/anydoc.wasm. Node 20+ runs the CLI without npm dependencies.

    node cli.mjs tests/docx/handmade-outline.docx
    node cli.mjs tests/csv/sheet.csv csv
    node cli.mjs report.docx > report.md

Open docs/index.html directly for the offline demo. Regenerate it with `node bundle.mjs` after rebuilding Wasm.

To use the unbundled demo, serve this directory locally with the following command and visit http://localhost:8080/ in a browser with WebAssembly SIMD support. Files stay in a worker in the current tab. The displayed time includes input and output copies, decoding, and conversion. It excludes opening the file and compiling the module.

    python3 -m http.server 8080 --bind 127.0.0.1

## Rebuild and verify

Install Blood 0.0.28, Clang and wasm-ld (tested with LLVM 19). Set BLOOD_CC and BLOOD_WASM_LD to their executable paths if using versioned commands. Vendored packages require no network access during the build.

    blood check anydoc
    ./build.sh
    npm ci --ignore-scripts
    npm test
    npm run compare
    npm run bench

Run commands from this directory. The tests instantiate the artifact with no import object and verify the import list is empty. They exercise all readers, error handling, output buffer resizing, and oversized or deeply nested inputs. They are regression tests, not a security audit. The JS wrapper limits input to 32 MiB and output to 64 MiB. ZIP limits include 4,096 entries, 16 MiB per entry (32 MiB for XLSX worksheet XML) and 64 MiB total uncompressed data. Isolate workloads when evaluating untrusted files.

## How to read the results

[compatibility.txt](compatibility.txt) reports each format's files accepted by @firecrawl/anydoc-wasm 0.2.5, nonblank Blood conversions, and byte-identical Markdown outputs. The ordinary fixture folders contain 56 files. Two PDFs that the reference rejects are excluded. The abuse folder is tested separately. The direct comparison is against the npm release, whose outputs can differ from repository snapshots.

[benchmark.txt](benchmark.txt) contains median microseconds per synchronous conversion on Node 24.22.3, Linux x64, AMD EPYC 7763. Only nonempty, identical outputs are timed. Each implementation runs two warmup batches followed by eleven measured batches in alternating order. Each batch runs 2–300 conversions depending on file size. The last row is a generated 10,000-row CSV. Both modules are initialized before timing and both use their public JS byte-to-string entry points with explicit formats. Higher rust/blood ratios favor Blood. These numbers describe specific inputs and implementations. The port omits substantial document processing, so the timings cannot predict performance at full parity.

## Reader coverage

| Inputs | Implemented | Known gaps |
| --- | --- | --- |
| CSV, TSV | Quoted records, delimiter sampling, BOMs, UTF-16, Windows-1252 fallback, Markdown tables | Header inference, whitespace and escaping differ on some files |
| DOCX, PPTX | Package relationships, paragraphs, headings, some styles, lists, tables, cached PPTX charts and optional speaker notes | Complex numbering, charts without cached data, revision markup, equations and embedded objects |
| ODT, ODP, ODS | XML paragraphs, headings, basic lists and grids | Style inheritance, pagination, repeated and merged cells |
| XLSX, XLS, XLSB | Shared strings, common cell records, values and basic grids | Dates, number formats, merged cells, sheet boundaries and hidden content can differ |
| EPUB | Package spine order, basic XHTML markup | CSS, anchors, links, nested lists, metadata |
| RTF | Groups, basic style controls, escaped bytes and Unicode | Code pages, list tables, styles, nested tables and fallback characters |
| DOC, PPT | Compound file streams, Word pieces, PowerPoint text atoms | Extended DIFAT, some encodings, complex layout, masters, ordering and notes |
| PDF | Page selection, JSON, table and column modes, tagged spans, Type 1, MacRoman, WinAnsi, Form XObjects and fixed-width ToUnicode maps (including Identity-H) | Other composite encodings, graphics, reading order and layout. Unknown embedded glyphs can become replacement characters |

## Interface

Import initSync from index.mjs and pass it the Wasm binary. The returned object exposes formatFromBytes(Uint8Array), toMarkdownBytes(Uint8Array, optionalFormat) and pdfPages(Uint8Array, options). Use the csv hint for delimited text. Other hints are lowercase filename extensions. The raw exports detect(ptr,len) and convert(ptr,len,formatId,dest,capacity) operate on linear memory. ID 0 requests detection. Positive IDs follow the formats array in index.mjs. Conversion returns a byte count, including when a larger buffer is needed, or a negative error code. Allocate and release host buffers with blood_alloc and blood_free.

## Sources

- tests contains fixtures from firecrawl/anydoc at 6feb6c2aedd69b97fa8af112ffeb187dcf79986e. Its MIT notice is in tests/LICENSE. The CSV scoring and binary format readers draw on that project's source.
- vendor contains the Blood v0.0.27 csv, zip, xml and pdf package sources, excluding their test files. See vendor/LICENSE. The PDF reader has local changes in text.blood, layout.blood and cmap.blood and parse/xref.blood for fixed-width Unicode mappings, glyph fallbacks and recovery of malformed unused cross-reference slots.

See the [97-document evaluation](evaluation/README.md) for no-OCR text recovery, limitations, timings and reproduction steps.
