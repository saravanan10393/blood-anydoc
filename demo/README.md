# Studio and video

The studio opens with a synthetic inventory table. Use the Urdu PDF to check mixed-script identifiers and dates. Both fixtures are embedded in the offline studio. The separate 27-second silent MP4 streams only when the viewer requests playback. It uses the same two PDFs and quotes the [recorded evaluation](../evaluation/release/README.md) from the engine at `a44bceb`. The motion graphics illustrate extraction and timing. They do not replay a real-time screen recording.

## Rebuild from the repository root

Run `npm run site` to bundle the current Wasm, worker and samples. Use `npm run build` if the Blood source has changed.

The optional media build uses Node.js, Python with Pillow (RAQM) and NumPy, FFmpeg with libx264, and the Open Sans and DejaVu font packages on Linux.

```sh
python demo/render.py preview
python demo/render.py cover
python demo/render.py
```

The renderer reads actual page JSON through the adapter. The timing and accuracy labels are a snapshot. Refresh those labels, the site and transcript together after a new corpus run.

To recreate the fixtures, install ReportLab, FriBidi, DejaVu Sans and Noto Naskh Arabic. See [font notices](FONT-NOTICES.txt).

```sh
python demo/sample.py
python evaluation/rtl.py /tmp/anydoc-rtl
cp /tmp/anydoc-rtl/ur-visual-rtl.pdf demo/urdu.pdf
npm run site
```
