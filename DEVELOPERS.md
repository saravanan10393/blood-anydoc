# Developer guide

Blood AnyDoc converts bytes to Markdown. The release module in [docs/anydoc.wasm](docs/anydoc.wasm) runs without imports or a server. It requires a Wasm SIMD runtime. JavaScript handles transport and the browser UI. Rust is used only in development to compare outputs.

## CLI

With Node.js 20 or newer, run these commands in the checkout. The CLI has no npm runtime dependencies.

```sh
node cli.mjs tests/docx/handmade-outline.docx > outline.md
node cli.mjs tests/csv/sheet.csv
node cli.mjs - csv < tests/csv/handmade-quoted.csv
node cli.mjs tests/pdf/handmade-mixed.pdf
node cli.mjs tests/pdf/handmade-mixed.pdf --json
node cli.mjs tests/pdf/text.pdf --pages 2
```

The CLI writes Markdown to stdout and errors to stderr. It exits with 1 on a failed conversion and 2 for a missing input. Pass a lowercase format after the filename to override detection. Use the csv hint for signatureless streams, including TSV.

## Node.js

Save the following as example.mjs at the project root. Use a single instance for multiple sequential conversions.

```js
import { readFile } from 'node:fs/promises'
import { initSync } from './index.mjs'

const anydoc = initSync(await readFile('./docs/anydoc.wasm'))
const bytes = await readFile('./tests/xlsb/handmade-sheet.xlsb')
console.log(anydoc.formatFromBytes(bytes)) // xlsb
console.log(anydoc.toMarkdownBytes(bytes))
const csv = new TextEncoder().encode('Name,Qty\nBolts,42')
console.log(anydoc.toMarkdownBytes(csv, 'csv'))
```

## Per-page PDF text

Use `pdfPages` for page citations, splitting a document or routing pages with missing text to a separate OCR process. Call it with a Uint8Array and an optional page selection. The parser reads the PDF page tree, then extracts the selected pages under a shared decoding budget. Page numbers refer to the original PDF and start at one.

```js
const bytes = await readFile('./tests/pdf/handmade-mixed.pdf')
const report = anydoc.pdfPages(bytes, { targetPages: '1-2' })
console.log(report.totalPages) // 2
console.log(report.pages[0].text) // Text on the first page
console.log(report.pages.filter(page => !page.hasText).map(page => page.pageNum)) // [2]
```

- Omit `targetPages` or pass an empty string for all pages. Use `2,1` to change order, `1,3-5` for disjoint pages, or `2-` through the last page. Repeated page numbers repeat the page. Selections are limited to 4,096 UTF-8 bytes. Out-of-bounds and reversed ranges throw RangeError.
- `totalPages` is the document count before selection. Each page has `pageNum`, `width`, `height`, `text` and `hasText`. Dimensions are unrotated PDF user units from CropBox or MediaBox, zero when unavailable. Page text is trimmed. A tab may separate widely spaced text on one baseline.
- `hasText` reports whether any non-whitespace text was extracted. A blank page, scanned image or unsupported content can all have no text. This flag cannot determine which pages need OCR. The JSON method keeps empty pages even when the whole PDF lacks text.
- In the CLI, `--pages` implies `--json`. In the studio, open **Mixed PDF** or choose a PDF, select **Page JSON**, enter a page range and click **Extract**. Copy or download the JSON, or switch back to the full Markdown view.

## Structured documents

```js
import {initSync} from './index.mjs'
import {readFileSync} from 'node:fs'
const engine = initSync(readFileSync('docs/anydoc.wasm'))
const doc = engine.document(readFileSync('report.pdf'), 'pdf', {
  maxWords: 256, stripHeaders: true
})
for (const page of doc.pages) {
  for (const chunk of page.chunks) {
    console.log(chunk.id, chunk.pageNum, chunk.heading, chunk.text)
  }
}
```

The analyzer returns schema version 1, format, byte count, totalPages and pages. All readers share the page, Markdown and chunk fields. Formats without a physical page model return a single logical page. Supply the CSV hint for delimited data. Use `node cli.mjs report.pdf --document --words 256 --strip-headers` for JSON.

Chunk boundaries follow paragraph breaks, Markdown headings, tables, standalone dollar-delimited equations and a whitespace **word** budget from 1 to 8,192. This is a deterministic structural splitter. It has no embeddings or model-specific tokenizer. Headings and tables remain intact even above budget and carry `oversize`. Chunk IDs include page, FNV content fingerprint and ordinal. Pair `contentId` with your own document identity when indexing. Fingerprints can collide and identical content repeats IDs. Use the ordinal to distinguish duplicate occurrences. If a page begins with the previous page's last table header, `continuationOf` points to its chunk. Check that link against the source before joining rows. Repeated first and last lines matching the first page on at least two thirds of three or more pages can be removed. Raw page text remains available.

PDF pages also include the following fields.

- `runs` contains local text positions, estimated half-em widths and a first-strong-character direction hint. Dimensions are in unrotated content coordinates. Graphics transforms, font metrics, rotated text and forms can make boxes unsuitable for exact highlighting. Run strings retain the decoded source for position matching.
- `alignedTables` holds groups of run indices for three or more equal-width rows sharing horizontal anchors. `ruledCells` records adjacent stroked rectangles and the run indices inside each. These are candidates, not a complete ruled-line detector. `tables` uses the separate whitespace-based table recognizer. `geometryTruncated` warns when a geometry budget is reached.
- `images` lists offsets and lengths of referenced, directly encoded JPEG streams. Obtain bytes with `bytes.slice(offset,offset+length)`. These are untrusted compressed objects. Inline images, vector figures, masks and other codecs are outside this API.
- Document-level `metadata` includes decodable PDF title and author strings. Unsupported values may be empty. Glyph confidence does not assess cell assignment, reading order or recognition of formulas.

## Right-to-left text

Use `rtl` for PDFs with a text layer. It describes the **source order**. The returned text is intended for a Unicode-aware viewer. Use `dir="auto"` and CSS `unicode-bidi: plaintext` on plain-text previews. Keep text as text when displaying untrusted content, including directional controls.

```js
const doc = engine.document(bytes, 'pdf', { rtl: 'auto', maxWords: 160 })
for (const page of doc.pages) {
  if (page.rtlOrderUncertain || page.rtlPageInference) console.warn('Review', page.pageNum)
  console.log(page.markdown)
}
// Retry a known visual-order page with an RTL paragraph base.
const retry = engine.pdfPages(bytes, { targetPages: '2', layout: 'auto', rtl: 'visual-rtl' })
```

| Option | Behavior |
| --- | --- |
| `auto` | Use joining forms, final letters and punctuation. Fall back to evidence from other cells on the same page, then logical order. |
| `logical` | Expand supported Arabic and Hebrew presentation forms without changing sequence. |
| `visual-rtl` | Recover an RTL paragraph from glyphs painted left to right, retaining embedded Latin and number spans. |
| `visual-ltr` | Recover RTL spans within an LTR paragraph painted left to right. |
| `preserve` | Keep the PDF extractor's decoded sequence and presentation forms. Position-based line joins still apply. |

Explicit `rtl` applies to page text, Markdown, layout tables and chunks. Geometry runs and tagged spans retain the original decoded strings. Without this option, raw extraction and JSON `text` keep source order. Layout Markdown and document chunks use automatic recovery by default. The studio starts in explicit `auto`. The CLI takes `--rtl`, the JS generator, batch and worker accept `rtl`, and Python supports `engine.document(data, rtl='auto')` and `engine.markdown(data, rtl='visual-rtl')`.

On PDF JSON pages, `rtlReordered` indicates visual recovery ran, `rtlPageInference` indicates use of page evidence, and `rtlOrderUncertain` flags ambiguous cells with no decisive evidence, explicit directional controls, or a long cell that exceeded the reordering limit. These optional fields are emitted only when true. Inspect both inference and uncertainty. Neither glyph confidence nor a missing warning proves correct order.

The zero-import Blood module uses Unicode 15.1 bidirectional classes, marks, mirrors and selective presentation-form decompositions. Regenerate with `python3 tools/rtl_data.py /path/to/ucd` using an extracted Unicode 15.1 UCD. See [Unicode terms](UNICODE-LICENSE.txt). Each line and tab-separated cell is independent. Cells over 65,536 UTF-8 bytes and cells with explicit bidi controls retain their sequence. The inverse heuristic cannot reconstruct arbitrary visual permutations, missing glyph mappings, vertical writing or ambiguous paragraph bases. It does not implement a full Unicode display engine. See [evaluation](evaluation/RTL.md).

The reader preserves observed spacing around positioned slashes in versioned Noto Nastaliq and keeps the first glyph’s font identity when a text object ends with a font change. The [reading-order fixtures](evaluation/release/reading-order.json) exercise these paths. They cover selected excerpts only.

For Nastaliq, the parser uses the initial text matrix to group adjacent runs with displaced glyph components. It recognizes Nastaliq and Nastaleeq in PDF font names. Arabic marks painted on their own line between Arabic letters can rejoin the word during automatic or visual recovery. The decoder expands two-letter ligatures in legacy Adobe Arabic Type 1 fonts in paint order. These are heuristics. Check for U+FFFD replacement characters, especially when a subset font maps glyphs to zero. For Noto Nastaliq Urdu 3.007, a bounded Blood lookup can recombine dots, bases and displaced marks across positioning moves and clipped runs. It requires an embedded TrueType Identity mapping, matching font name and revision. Some glyphs have multiple interpretations, and a plausible substitution can still be wrong. Changing the order cannot restore missing Unicode. Verify mixed identifiers, dates and amounts against the rendered page before indexing or automating decisions.

Automatic tables can include recurring rows of numeric fields packed into one tab stop or painted vertically after row labels. These rules require three matching rows, except for vertically stacked pairs of values where two matching rows suffice. Review merged headers and multi-line labels against the original.

Native Office and CSV readers keep logical Unicode text. RTF supports Unicode escapes, directional marks and declared Windows-1255 and Windows-1256 encodings. Font-specific legacy encodings can still need a mapping. No OCR runs.

## Release candidate 2

- Simple-font spacing can use PDF advances, character and word spacing, and separate text matrices. Literal Type 1 StandardEncoding declarations, Greek glyph names and additional Computer Modern Roman variants are supported. For Type 3 bitmap fonts a name like `s65` in slot 65 retains the printable base code. This convention is heuristic and custom glyphs may be wrong. Check scientific notation, formulas and custom fonts against the source.
- PDF extraction reads bounded, direct ActualText strings in marked content. Empty Unicode destinations become replacement characters. A missing ToUnicode map may be recovered from a CIDFontType2 embedded TrueType Unicode format 4 cmap when the CID-to-glyph map is identity. The 90ms and 90pv RKSJ fallback uses a Windows Japanese table and can differ on variant-specific glyphs. Identity-V codes can be decoded, but vertical geometry still needs review.
- Auto RTL also looks for recurring word-edge patterns and Persian function words. Direction is a heuristic. Check short headers, especially cover pages, and review PDFs with broken character maps. Automatic column ordering uses the majority first-strong direction in a detected prose block. Table layout can combine alternating labels and numeric rows, and recognize dot leaders in numeric reports. Check inferred grids against the original.
- PDF document pages may contain `annotations` with `type` and `text`. Supported types are `link` (HTTP or HTTPS), `fieldName` (direct widget name only) and `note` (text annotation contents). Never execute these values or automatically open links. Treat notes as sensitive. Annotation parsing is best effort, capped at 1,024 entries per page and 16,384 per call. `annotationsIncomplete` flags parsing or budget failures.
- DOCX ignores deleted and moved-away revision text. For internal header, footer, footnote and endnote relationships use `engine.toMarkdownBytes(bytes,'docx',{includeWordExtras:true})` or `--word-extras`. This appends parts once, without assigning them to pages. External relationships are skipped. PPTX extracts linked diagram text in XML order. XLSX prefers cached values and labels formulas with absent caches. It never evaluates formulas. Excel date formats, drawing order, nested tables and merged geometry remain incomplete.

### Bounded processing

The package includes TypeScript declarations. In Node, use a disposable worker for untrusted inputs. The following iterator snapshots the bytes, reads one page batch at a time and applies a deadline across the iteration, including time you spend consuming pages. It reparses the PDF per batch. The entire source must still fit the 32 MiB limit.

```js
import { pagesIsolated } from 'blood-anydoc/isolated'
for await (const page of pagesIsolated(bytes, { batchSize: 8, timeoutMs: 30000, rtl: 'auto' })) {
  if (page.rtlOrderUncertain || page.rtlPageInference) await queueReview(page)
  else await save(page)
}
```

Worker JavaScript heap limits do not cap Wasm linear memory. Use OS memory and CPU quotas plus concurrency limits for a service. Monitor timeouts, extraction errors, empty pages, replacement counts and uncertain order without logging source text.

Build a local Python wheel with `python tools/wheel.py` using setuptools 77+ and wheel. Install the resulting wheel in dist. The packaged SDK bundles the same Wasm as the browser. On Wasmtime 36, `Engine(memory_bytes=134217728, fuel=100000000)` sets an example store memory ceiling and per-call fuel budget. Choose limits from your workload. Fuel counts Wasm work rather than wall time. Discard engines after traps. Use `markdown(data, 'docx', include_word_extras=True)` for the additional Word parts.

## Batch and language adapters

```js
import {convertBatch} from './isolated.mjs'
for await (const item of convertBatch(inputs, {concurrency:2, structured:true, maxWords:128})) {
  if (item.error) console.warn(item.index, item.error.code)
  else await save(item.value)
}
```

The ordered batch adapter accepts sync or async iterables and runs 1–8 workers. Set `structured:true` on `convertIsolated` for the same document API. Errors include `UNSUPPORTED_FORMAT`, `INVALID_OR_LIMIT`, `PDF_READ_ERROR` for detailed layout failures and `TIMEOUT` for worker deadlines. `engine.pages(bytes,{batchSize:8})` yields selected PDF pages in batches, reparsing the original buffer for each range. This bounds the returned result per batch and increases CPU cost. It still requires complete input bytes.

For Python, install `wasmtime==36.0.0` and put the checkout's bindings directory on PYTHONPATH. The adapter passes bytes directly to the same compiled Blood module.

```python
from blood_anydoc import Engine
from pathlib import Path
engine = Engine()
report = engine.document(Path("report.pdf").read_bytes(), max_words=128)
print(report["pages"][0]["chunks"])
```

Run `npm pack` for the versioned Node/browser package. Install the local tarball, import `initSync` from `blood-anydoc`, and resolve `blood-anydoc/anydoc.wasm` through your bundler. To host the browser module yourself, serve the matching docs/index.mjs and docs/anydoc.wasm together with immutable versioned URLs and appropriate CORS headers. For a GitHub CDN use `https://cdn.jsdelivr.net/gh/saravanan10393/blood-anydoc@COMMIT/docs/index.mjs` and the matching Wasm URL, replacing COMMIT with the same audited revision in both. No npm registry publication is implied.

## Layout and quality

PDF Markdown defaults to automatic layout in JavaScript, the isolated worker, the CLI, Python and the studio. This can change spaces, line breaks and table formatting. To skip layout analysis, pass `{layout: 'raw'}`, `--layout raw` or Python’s `layout='raw'`. Page APIs and CLI JSON still default to raw. Choose `auto` explicitly for page-level diagnostics and table arrays. These layout options are PDF-only.

```js
const report = engine.pdfPages(bytes, {layout:'auto', targetPages:'1-2'})
for (const page of report.pages) {
  console.log(page.pageNum, page.glyphConfidence, page.needsReview)
  for (const rows of page.tables) console.table(rows)
}
console.log(report.taggedSpans)
const markdown = engine.toMarkdownBytes(bytes, 'pdf', {layout:'auto'})
```

- `text` keeps the extracted stream order. `markdown` applies the requested layout. `tables` contains arrays of rows with string cells. Treat the first row as a candidate header. `columnBlocks` counts blocks reordered to read down each column.
- `auto` looks for repeated horizontal gaps across at least three lines. Predominantly wordy bands become columns and numeric bands become tables. `columns` and `tables` prefer the specified interpretation for matching bands of two or more lines. Prefer raw mode for rotated content, ragged tables or uncertain order. Unreliable spacing, wrapped cells, alignment and headers can cause false positives or omissions.
- For staggered numeric tables, `auto` and `tables` compare repeated horizontal positions across three or more rows. A skipped position yields an empty string. This pass requires an intact trace of up to 5,000 runs and 512 KiB of page text. If the trace disagrees with the text after whitespace removal, the parser keeps the text-based layout to avoid undoing RTL ordering. Check inferred gaps and headers against the page before using financial values.
- The parser also checks nearby row widths for joined decimals, repeated group headings, short survey answers and sparse rows below a year axis. A rectangular sequence of values painted down each column can be transposed after a header and row labels. This pass examines up to 4,096 lines. Missing interior columns, wrapping and repeated values can still lead to incorrect associations. Compare important cells against the page, even if `needsReview` is false.
- `taggedSpans` records explicit merged cells from the PDF structure tree, using one-based document table, row and column indices. It requires a page association and direct span attribute dictionary. Table indices are independent of inferred visual bands. Absent tags, nested tables, attributes in arrays and unsupported structures can leave this list empty. The reader does not fabricate spans for untagged documents.
- `glyphConfidence` is the integer percentage of visible decoded Unicode scalars other than U+FFFD, or zero for empty pages. `replacementCount` counts these placeholders and `needsReview` marks scores below 98. Even a score of 100 can miss a whole column or misread a number. Verify important fields against the source.
- Detailed PDF failures use `error.code === 'PDF_READ_ERROR'`. The Wasm `pdf_layout` export accepts a mode between the selection length and output pointer, numbered 1–3 for auto, columns and tables. Its JSON may contain an error string. Existing raw exports retain their signatures.

## Presentation and spreadsheet handling

```js
const deck = engine.toMarkdownBytes(presentation, 'pptx', {includeNotes:true})
```

PPTX conversion follows internal slide relationships for cached chart series and retains point indices, matching category / X to value / Y. External data is never refreshed. Missing caches, multi-level categories, chart styles, derived labels and unrepresented values can be lost. Use the notes option only when the recipient may see speaker notes. Notes are excluded by default.

The Office scanner consumes XML in 64 KiB chunks, carrying incomplete tokens across boundaries. ZIP decoding still inflates an individual worksheet in memory. Shared strings, the original input and the final Markdown also consume memory. This API does not stream a network upload or return partial rows.

```sh
node cli.mjs report.pdf --layout auto --json
node cli.mjs report.pdf --layout tables
node cli.mjs slides.pptx pptx --notes
```

## Running a service

```js
import {convertIsolated} from './isolated.mjs'
const report = await convertIsolated(bytes, {
  json:true, layout:'auto', timeoutMs:15000, signal:request.signal
})
```

Each call copies the input into a new Node worker and disposes of the worker after conversion. It rejects aborted requests and reports `TIMEOUT` on deadline expiry. The browser studio stops conversions after 30 seconds. Enforce request size before buffering, cap concurrency, and use an OS-level memory limit for untrusted workloads. A worker heap limit does not cap Wasm linear memory. Escape Markdown and sanitize rendered HTML, including URLs, before display. Avoid logging documents or extracted content.

## Browser

Copy index.mjs and docs/anydoc.wasm to your app, preserving their relative paths. Load this script as a module, with a file input and a pre element on the page.

```html
<input type="file" id="source">
<pre id="result"></pre>
<script type="module">
  import { initSync } from './index.mjs'
  const response = await fetch('./docs/anydoc.wasm')
  if (!response.ok) throw Error('Wasm download failed')
  const engine = initSync(await response.arrayBuffer())
  const output = document.querySelector('#result')
  document.querySelector('#source').onchange = async event => {
    const file = event.target.files[0]
    if (!file) return
    try {
      const input = new Uint8Array(await file.arrayBuffer())
      const hint = /\.(csv|tsv)$/i.test(file.name) ? 'csv' : undefined
      output.textContent = engine.toMarkdownBytes(input, hint)
    } catch (error) {
      output.textContent = error.message
    }
  }
</script>
```

Conversion is synchronous. For large files move it to a worker as in [worker.mjs](worker.mjs) and [studio.mjs](studio.mjs). Treat output as untrusted text. If you render Markdown as HTML, sanitize it and consider disabling external image loads. For offline use open docs/index.html directly. Its module, samples and benchmark data are embedded.

## API and failure modes

| Function | Result |
| --- | --- |
| initSync(wasmBytes) | Checks for zero imports, instantiates the module and returns the methods below |
| formatFromBytes(bytes) | Lowercase format string or undefined, including for CSV |
| toMarkdownBytes(bytes, format?) | UTF-8 decoded Markdown string, possibly partial |
| pdfPages(bytes, {targetPages}?) | PDF document count and selected page records |

Inputs must be nonempty Uint8Array values up to 32 MiB. Node Buffers work too. The adapter throws RangeError for size and input type violations, and Error for unknown hints, failed detection and invalid documents. Conversion has a 64 MiB output limit. Keep a copy of the original. A successful call does not guarantee complete extraction. Page notices in recovered PDFs are plain Markdown. Blank pages and scans can both trigger them. Markdown conversion fails for a PDF with no extractable text. No OCR service is contacted.

The adapter has no toDocument method, asset API or hosted OCR option. See [reader coverage](README.md#reader-coverage) for format-specific differences.

## Direct WebAssembly use

The engine uses linear memory and 32-bit pointers. All byte lengths are in bytes. The [manifest](engine/package.blood) declares no capabilities.

1. Instantiate the binary with an empty import object. Allocate input with blood_alloc(n, 16). A zero pointer indicates failure.
2. Copy the input bytes into memory. Optionally call detect(inputPtr, n). It returns 0 for unknown data.
3. Allocate a separate output buffer. Call convert(inputPtr, n, formatId, outputPtr, capacity). Use formatId 0 to detect. The result is the required length, -1 for unsupported formats or -2 for invalid data or a limit. A length above capacity means retry with a larger buffer.
4. Read the result from a fresh view of memory.buffer after the call. Memory growth invalidates older views. Free both allocations with blood_free(pointer, allocatedLength), including on errors.

| ID | Format | ID | Format |
| --- | --- | --- | --- |
| 1 | csv | 8 | ods |
| 2 | rtf | 9 | epub |
| 3 | docx | 10 | pdf |
| 4 | pptx | 11 | doc |
| 5 | xlsx | 12 | ppt |
| 6 | odt | 13 | xls |
| 7 | odp | 14 | xlsb |

The PDF-only export `pdf_pages(inputPtr, inputLen, selectionPtr, selectionLen, outputPtr, capacity)` uses the same allocation and retry rules. Pass 0 for both selection arguments to include all pages. Otherwise pass a UTF-8 range string in its own buffer. The result is a JSON byte count, -2 on extraction failure or -3 for an invalid range. The Blood module handles page selection and JSON encoding.

## Office layout

The binary PowerPoint reader converts rectangular groups of touching text boxes to Markdown tables. It retains text in source order for irregular or overlapping groups. Empty boxes, merged headers and drawing-only tables may lack enough information for a grid. XLSX retains single-sheet titles unless they are the default Sheet1 or already appear at the start of the first cell. Multiple sheets keep separate headings.

## Build, test and deploy

Use Blood 0.0.28, Clang and wasm-ld (tested with LLVM 19), plus Node 20+. Release builds use the Blood size optimization profile (`--opt s`) and full link-time optimization. Set BLOOD_CC and BLOOD_WASM_LD to versioned executable paths if needed. The first two steps below work with the checked-in binary.

```sh
npm ci --ignore-scripts
npm test
blood check anydoc
npm run build
npm test
npm run compare
npm run bench
```

Rebuild the Pages files after editing studio sources or updating benchmark.txt with `npm run site`. The build script runs this automatically after compilation. Serve the static preview with `python3 -m http.server 8080 --directory docs --bind 127.0.0.1`. The [live demo](https://saravanan10393.github.io/blood-anydoc/) deploys from the root of the gh-pages branch. Commit the generated docs files along with source changes. The page runs without external scripts, web fonts, telemetry, or file uploads.

For the maintainer of saravanan10393/blood-anydoc, run `./publish.sh` from a checkout with GitHub CLI push access after committing changes on main. It pushes main, then publishes the committed docs tree to gh-pages if it changed. Both pushes are fast-forward only. A regular push to main alone will not update the live demo.
