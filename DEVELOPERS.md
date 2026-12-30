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

## Layout and quality

The library defaults to `layout: 'raw'`. Choose `auto` in the API or CLI for page-level diagnostics, Markdown and table arrays. The studio starts in auto mode. These options are PDF-only.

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

## Build, test and deploy

Use Blood 0.0.27, Clang and wasm-ld (tested with LLVM 19), plus Node 20+. Set BLOOD_CC and BLOOD_WASM_LD to versioned executable paths if needed. The first two steps below work with the checked-in binary.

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
