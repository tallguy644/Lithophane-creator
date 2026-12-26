/* node src/test.js [outdir]  — builds every kind of panel from a synthetic photo and checks each solid. */
const fs = require('fs'), path = require('path'), L = require('./core.js'), S = require('./settings.json');
const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const base = { mode: 'color', shape: 'flat', stand: 'lying', angle: 120, w: 100, h: 140, margins: { l: 3.9, r: 3.9, t: 4, b: 7.8 }, frameT: 4, levels: 4, depth: 2.2, cell: 0.8, blend: 'clumps', brightness: 0, contrast: 0, saturation: 15, inks: ['#0086D6', '#EC008C', '#F4EE2A'], name: 'Test' };
const none = { l: 0, r: 0, t: 0, b: 0 }, three = { l: 3, r: 3, t: 3, b: 3 };
const cases = {
  lightbox: {}, parts: { half: true }, dots: { blend: 'dots' }, small: { w: 50, h: 70, margins: three, frameT: 3 }, nofr: { w: 60, h: 40, margins: none, levels: 3, blend: 'flat', cell: 1.2 }, rich: { w: 60, h: 60, levels: 5, cell: 0.4, margins: three },
  wide: { w: 210, h: 140, margins: three },
  white: { mode: 'white', depth: 2.2, margins: three, frameT: 3 }, upright: { mode: 'white', depth: 2.2, stand: 'upright', w: 60, h: 80 },
  curved: { mode: 'white', depth: 2.2, shape: 'curved', w: 120, h: 90, margins: three, frameT: 3 }, lamp: { mode: 'white', depth: 2.2, shape: 'curved', angle: 300, w: 200, h: 100, margins: none }
};
function photo(nx, ny) {
  const a = new Uint8ClampedArray(nx * ny * 4);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const u = x / nx, v = y / ny, i = (y * nx + x) * 4, d = Math.hypot(u - 0.5, v - 0.4);
    const h = (u * 6) % 6, f = k => { const q = (k + h) % 6; return 255 * (1 - 0.8 * Math.max(0, Math.min(1, q, 4 - q))); };
    if (d < 0.25) { a[i] = 226; a[i + 1] = 172; a[i + 2] = 140; } else if (v > 0.8) { a[i] = a[i + 1] = a[i + 2] = u * 255; } else { a[i] = f(5); a[i + 1] = f(3); a[i + 2] = f(1); }
    a[i + 3] = 255;
  }
  return a;
}
let bad = 0;
for (const [nm, o] of Object.entries(cases)) {
  const p = { ...base, ...o, name: nm }, g = L.layout(p), t0 = Date.now();
  const an = L.analyze(photo(g.nx, g.ny), p, o.half && Uint8Array.from({ length: g.nx * g.ny }, (_, i) => i % g.nx < g.nx / 2 ? 255 : 0)), t1 = Date.now(), b = L.build(an, p), t2 = Date.now(), z = L.make3MF(b, p, S), t3 = Date.now();
  let vol = 0, notes = [];
  for (const m of b.parts) {
    const e = new Map(), n = m.v.length / 3;
    for (let i = 0; i < m.t.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.t[i + k], c = m.t[i + (k + 1) % 3], key = a * n + c; e.set(key, (e.get(key) || 0) + 1); }
    let open = 0, multi = 0; for (const [k, c] of e) { const a = Math.floor(k / n), d = k % n; if (c > 1) multi++; if (!e.has(d * n + a)) open++; }
    const v = m.volume(); vol += v; if (open || multi || v <= 0) notes.push(`${m.name}: open ${open} multi ${multi} vol ${v.toFixed(2)}`);
  }
  const want = L.stats(an, p).grams / 0.00124, off = Math.abs(vol / want - 1), flat = p.shape === 'flat';
  if (o.half) { let l = 0, r = 0; an.n.forEach(a => a.forEach((v, i) => { if (i % g.ncx < g.ncx / 2) l += v; else r += v; })); if (!l || r) notes.push('ink outside the color part'); }
  if (notes.length || (flat && off > 0.02) || L.problems(p).length) bad++;
  const size = z.reduce((s, c) => s + c.length, 0);
  console.log(nm.padEnd(9), b.size.map(v => v.toFixed(1)).join('x'), 'parts', b.parts.length, 'tris', b.parts.reduce((s, m) => s + m.tris, 0), (size / 1e6).toFixed(1) + 'MB', `ms ${t1 - t0}/${t2 - t1}/${t3 - t2}`, 'vol off', (off * 100).toFixed(2) + '%', notes.join('; ') || 'solid', L.problems(p).join());
  if (out) fs.writeFileSync(path.join(out, nm + '.3mf'), Buffer.concat(z.map(c => Buffer.from(c))));
}
process.exit(bad ? 1 : 0);
