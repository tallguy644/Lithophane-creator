# Lithophane Creator

Turns a photo into a print-ready lithophane 3MF, right in the browser. Photos never leave the device.

- **Color:** cyan, magenta, yellow and white PLA (slots 1-4), printed lying down, picture side on the bed.
  Each ink gets its own band of layers, so a panel needs only about 12 filament swaps.
- **White only:** flat lying down, flat standing up, or curved (up to a 300 degree lamp shade).
- The 3MF carries Flashforge Creator 5 (0.4 nozzle) print settings, taken from OrcaSlicer's profiles.
- Light box sizes (LightboxV2): Small 106 x 156, Medium 156 x 156, Large 156 x 207 mm, all 3.9 mm thick at the edge
  (the frame leaves 4 mm),
  plus the first 107.8 x 151.8 mm box. "Add a light box" saves more, in that browser only.

`index.html` is the whole app; host it anywhere.

## Editing

- `src/core.js` color separation, meshes and the 3MF writer (also runs in Node)
- `src/page.html`, `src/app.js`, `src/worker.js` the page
- `src/settings.json` print settings, made by `src/make-settings.py`
- `node build.js` rebuilds `index.html`
- `node src/test.js [outdir]` builds every panel type and checks each solid is watertight

The preview is a simulation. Real colors depend on how see-through the filament is, so print a small test first.

Credits: fflate (MIT); printer profiles from OrcaSlicer (AGPL-3.0).
