# Developer guide

Blood AnyDoc converts bytes to Markdown. The release module in [docs/anydoc.wasm](docs/anydoc.wasm) runs without imports or a server. It requires a Wasm SIMD runtime. JavaScript handles transport and the browser UI. Rust is used only in development to compare outputs.

## CLI

With Node.js 20 or newer, run these commands in the checkout. The CLI has no npm runtime dependencies.

```sh
node cli.mjs tests/docx/handmade-outline.docx > outline.md
node cli.mjs tests/csv/sheet.csv
node cli.mjs - csv < tests/csv/handmade-quoted.csv
node cli.mjs tests/pdf/handmade-mixed.pdf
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
| initSync(wasmBytes) | Checks for zero imports, instantiates the module and returns the two methods below |
| formatFromBytes(bytes) | Lowercase format string or undefined, including for CSV |
| toMarkdownBytes(bytes, format?) | UTF-8 decoded Markdown string, possibly partial |

Inputs must be nonempty Uint8Array values up to 32 MiB. Node Buffers work too. The adapter throws RangeError for size and input type violations, and Error for unknown hints, failed detection and invalid documents. Conversion has a 64 MiB output limit. Keep a copy of the original. A successful call does not guarantee complete extraction. Page notices in recovered PDFs are plain Markdown. Blank pages and scans can both trigger them. A PDF with no extractable text fails. No OCR service is contacted.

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
