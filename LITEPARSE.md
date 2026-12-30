# PDF comparison with LlamaIndex LiteParse

This is a small regression study of [LiteParse](https://github.com/run-llama/liteparse) 2.26.0 and Blood AnyDoc. The reference is the native Node package with OCR disabled and JSON output. Blood is the zero-import Wasm module. LiteParse is only used for the optional comparison. No LiteParse code or model is bundled.

## Findings

A PDF can store a sentence as independent text objects, for example when the writer switches fonts. Blood previously ended the line at every text object. In [text.pdf](tests/pdf/text.pdf) this produced seven separate lines for one sentence. Blood now keeps the following sentence on one line, as LiteParse does.

> Plain paragraph with bold, italic, and struck runs.

The parser uses the text positions of adjacent horizontal runs, including common Td and Tm operations. It considers baselines within 0.5 PDF units, preserves existing spaces, attaches punctuation and inserts a tab for large estimated gaps. It accounts for intervening graphics transforms enclosed by save and restore operations. Spacing is heuristic. The parser does not reconstruct arbitrary transformations, glyph advances, or column order.

| Fixture | LiteParse pages | Blood pages | Pages with text in both | Matching nonempty lines before | Matching nonempty lines after |
| --- | ---: | ---: | ---: | ---: | ---: |
| text.pdf | 2 | 2 | 2 | 12 of 39 | 23 of 39 |
| handmade-mixed.pdf | 2 | 2 | 1 | — | 1 of 1 |
| handmade-scanned.pdf | 2 | 2 | 0 | — | No text to compare |

All six pages agreed on original page number, dimensions within 0.1 unit, and presence of non-whitespace text. The JSON endpoint keeps pages without extractable text. Markdown mode still rejects the fully scanned file and emits a notice for an empty page in a mixed document.

The before comparison uses the Markdown output of commit d775789 for the text document. Its PDF output was plain text with notices for blank pages, so before counts for the two documents with empty pages are omitted. The new result uses the text of each JSON page. The harness trims each line, collapses whitespace runs, drops empty lines and counts matching lines across the document, consuming duplicates once. The old output had 79 nonempty lines and the new output had 45. This measure ignores ordering and does not penalize extra lines. Agreement with another parser is not a ground-truth accuracy score. For example, Blood inserts spaces after some list markers that LiteParse leaves attached to the first word.

## Remaining differences

| Capability | Blood AnyDoc |
| --- | --- |
| Page selection, text and dimensions | Available in [pdfPages](DEVELOPERS.md#per-page-pdf-text), the CLI and studio. JSON is a subset with an additional hasText flag. |
| Spatial text and coordinates | Adjacent baseline grouping only. No glyph or word bounding boxes, rotation-aware reading order or reliable multi-column reconstruction. |
| OCR and complexity detection | No OCR engine or scan classification. Empty text may mean a blank page, image, unsupported encoding or other missing content. |
| PDF Markdown structure | No general heading, link, table or list inference. Numbered markers and tab-separated text do not imply semantic structure. |
| Fonts and writing systems | Composite fonts, right-to-left text, some Unicode mappings, superscripts and inline graphics remain incomplete. |
| Page rendering | No screenshots, embedded image extraction or rendered page previews. |

## Reproduce

Run from a Git checkout with Node.js and npm. The separate prefix keeps the native comparator out of the app dependencies.

```sh
tmp=$(mktemp -d)
npm install --prefix "$tmp" --ignore-scripts @llamaindex/liteparse@2.26.0
git show d775789:docs/anydoc.wasm > "$tmp/before.wasm"
NODE_PATH="$tmp/node_modules" npm run compare:pdf -- "$tmp/before.wasm"
```

Omit the final argument and the git show step to compare only the current binary. The [comparison harness](tests/liteparse.mjs) prints JSON records. [PDF regression tests](tests/pages.mjs) assert expected strings and page records without LiteParse, including a generated document with punctuation, a literal form feed, escaped quotes, a real line break and a large horizontal gap.
