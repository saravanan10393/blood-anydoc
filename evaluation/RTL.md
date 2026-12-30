# RTL extraction benchmark

This is a **development set** of 24 generated, single-page PDFs. It tests extraction from known Unicode text layers. We used failures in this set to improve the parser. These scores do not predict accuracy on arbitrary PDFs.

## Exact lines in logical order

| Source | Expected | Blood auto | Blood with known order | LiteParse |
| --- | ---: | ---: | ---: | ---: |
| Logical | 40 | 40 | 40 | 0 |
| Visual, RTL paragraph | 40 | 40 | 40 | 27 |
| Visual, LTR paragraph | 40 | 40 | 40 | 2 |
| Unshaped visual text with context | 20 | 20 | 20 | 13 |
| Isolated words, both orders | 8 | 4 | 8 | 4 |
| **Total** | **148** | **144** | **148** | **46** |

| Language | Expected | Blood auto | Blood with known order | LiteParse |
| --- | ---: | ---: | ---: | ---: |
| Arabic | 37 | 36 | 37 | 12 |
| Hebrew | 37 | 36 | 37 | 12 |
| Persian | 37 | 36 | 37 | 12 |
| Urdu | 37 | 36 | 37 | 10 |

Blood auto returned 20 fully matching pages, Blood with the known order returned 24, and LiteParse returned 4. We compare each expected line to the same ordinal nonempty line after trimming its ends. Internal spaces, punctuation and mark order count. A split line can shift later matches. Blood produced 148 nonempty lines in each mode and LiteParse produced 149. This measures strict logical line recovery. It does not measure character accuracy or visual rendering.

**Where auto failed.** All four misses were single unshaped words in visual order. Without context these could also be legitimate logical sequences. Blood preserved the source and flagged all four. In total, 12 pages carried `rtlOrderUncertain` and 10 used page inference. The known-order column supplies information about the generator that would need to come from the producer or a reviewer in practice. Use [source-order controls](../DEVELOPERS.md#right-to-left-text) to retry. A PDF mixing opposing orders in a cell can still need manual reconstruction.

**Real document check.** Separately, we inspected Camelot's `tests/files/tabula/arabic.pdf` from the [pinned archive](get.py). The previous build separated a vowel point, a number and an English name from surrounding words. The new build kept the point with the Arabic greeting and recovered the phrases `عندي 47 قطط` and `اسمي Jeremy في الانجليزية` after whitespace normalization. This is a spot check. Cell layout and whitespace still differ from the rendered page.

## Timing

The median of per-file warm medians was **0.166 ms** for Blood auto, **0.155 ms** with supplied order and **3.801 ms** for LiteParse 2.26.0 with OCR disabled. Each method ran once for output and then 11 times per file using in-memory bytes and a reused engine on Node 24.22.3. File generation, disk reads and initialization are outside timed calls. The Blood call returns page text and dimensions. The LiteParse call also computes spatial results. These are API timings on small synthetic pages. [Per-file output counts, flags and timings](rtl-results.json)

## Reproduction

Use Python with ReportLab 4.4.9, FriBidi 1.0.16, DejaVu Sans 2.37 and Noto Naskh Arabic (Debian fonts-noto-core 20201225). Run from the repository root.

```sh
npm install --prefix /tmp/rtl-ref @llamaindex/liteparse@2.26.0
python3 evaluation/rtl.py /tmp/rtl-pdfs
NODE_PATH=/tmp/rtl-ref/node_modules node evaluation/rtl.mjs /tmp/rtl-pdfs
```

The generator records logical strings before calling FriBidi. For visual cases it emits display glyphs or applies the visual index map to the original unshaped characters. It checks font coverage and removes unused lam-alef filler slots. The logical cases encode the input sequence directly. These are controlled text-layer fixtures, including some sequences that would require further shaping to display correctly. No reference library participates in Blood extraction. The tested zero-import Wasm SHA-256 is `6ca7084e5654cda9423b9c53a1ed84322198f84ac41faa6956604808e40e6ff9`.
