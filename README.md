# Lithophane Creator

Turns a photo into a print-ready lithophane 3MF, right in the browser. Photos never leave the device.

- **Color:** cyan, magenta, yellow and white PLA (slots 1-4), printed lying down, picture side on the bed.
  Each ink gets its own band of layers, so a panel needs only about 12 filament swaps.
- **White only:** flat lying down, flat standing up, or curved (up to a 300 degree lamp shade).
- The 3MF carries Flashforge Creator 5 (0.4 nozzle) print settings, taken from OrcaSlicer's profiles.
- "Light box photo" matches the 107.8 x 151.8 mm light box panel.

`index.html` is the whole app; host it anywhere.

## Editing

- `src/core.js` color separation, meshes and the 3MF writer (also runs in Node)
- `src/page.html`, `src/app.js`, `src/worker.js` the page
- `src/settings.json` print settings, made by `src/make-settings.py`
- `node build.js` rebuilds `index.html`
- `node src/test.js [outdir]` builds every panel type and checks each solid is watertight

The preview is a simulation. Real colors depend on how see-through the filament is, so print a small test first.

Credits: fflate (MIT); printer profiles from OrcaSlicer (AGPL-3.0).
