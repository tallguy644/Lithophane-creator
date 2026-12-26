/* Lithophane Creator core: photo -> colour separation -> solid meshes -> 3MF.
   No DOM. Runs in a Web Worker and in Node (see test.js). */
(function (root) {
  'use strict';
  const NODE = typeof module !== 'undefined' && module.exports;
  const fflate = NODE ? require('../lib/fflate.js') : root.fflate;

  const LH = 0.1, SKIN = 0.2, CAP = 0.2, BED = 256;
  const KW = 1.05;            // how fast white PLA blocks light, per mm (natural log)
  const PX = 0.4;             // brightness detail, mm
  const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
  const enc = v => v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const r4 = n => Math.round(n * 1e4) / 1e4;
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  /* Everything about size that both the preview and the mesh need. */
  function layout(p) {
    const color = p.mode === 'color', m = p.margins;
    const f = color ? Math.max(1, Math.round(p.cell / PX)) : 1;
    const nx = f * Math.max(4, Math.round(p.w / (PX * f))), ny = f * Math.max(4, Math.round(p.h / (PX * f)));
    const L = color ? p.levels : 0;
    const tmin = color ? r4(SKIN + 3 * L * LH + CAP) : 0.8;
    const tmax = r4(tmin + p.depth);
    const frame = Math.max(p.frameT || 0, tmin);
    return { color, f, nx, ny, ncx: nx / f, ncy: ny / f, L, tmin, tmax, frame, W: r4(p.w + m.l + m.r), H: r4(p.h + m.t + m.b) };
  }

  /* rgba: nx*ny pixels, row 0 = top of the photo. mask (optional): 255 = in color, 0 = black and white. */
  function analyze(rgba, p, mask) {
    const g = layout(p), { nx, ny, f, ncx, ncy, L, color } = g, N = nx * ny;
    const floor = Math.exp(-KW * p.depth);
    const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), Y = new Float32Array(N);
    const br = Math.pow(2, -p.brightness / 50), ct = 1 + p.contrast / 100, st = 1 + p.saturation / 100;
    const P = 1.6, fp = Math.pow(floor, P), norm = Math.pow(1 + fp, 1 / P);
    const curve = Float32Array.from({ length: 256 }, (_, i) => {
      let v = Math.pow(i / 255, br); v = 0.5 + (v - 0.5) * ct;
      return LIN[Math.round(Math.min(1, Math.max(0, v)) * 255)];
    });
    for (let i = 0; i < N; i++) {
      const a = rgba[i * 4 + 3] / 255, bg = 1 - a;
      let r = curve[rgba[i * 4]] * a + bg, gg = curve[rgba[i * 4 + 1]] * a + bg, b = curve[rgba[i * 4 + 2]] * a + bg;
      const y = lum(r, gg, b);
      const y2 = Math.pow(Math.pow(y, P) + fp, 1 / P) / norm;      // squeeze shadows into what the plastic can show
      const w = Math.min(1, y / (floor * 0.5)), q = y2 / Math.max(y, 1e-4);
      const s = color ? st * w * (mask ? mask[i] / 255 : 1) : 0;
      R[i] = Math.max(0, y2 + (r - y) * q * s); G[i] = Math.max(0, y2 + (gg - y) * q * s); B[i] = Math.max(0, y2 + (b - y) * q * s);
      Y[i] = y2;
    }
    const thick = new Float32Array(N), view = new Uint8ClampedArray(N * 4);
    const out = { g, thick, view, n: null };
    if (!color) {
      for (let i = 0; i < N; i++) {
        const t = Math.min(g.tmax, Math.max(g.tmin, g.tmin - Math.log(Y[i]) / KW));
        thick[i] = t;
        const v = Math.exp(-KW * (t - g.tmin));
        view[i * 4] = enc(v); view[i * 4 + 1] = enc(v * 0.985); view[i * 4 + 2] = enc(v * 0.95); view[i * 4 + 3] = 255;
      }
      return out;
    }

    // what each stack of c, m, y layers looks like with light through it (white = 1,1,1)
    const base = p.inks.map(h => hexRgb(h).map(v => Math.max(0.03, LIN[v])));
    const combos = [];
    for (let c = 0; c <= L; c++) for (let m = 0; m <= L; m++) for (let y = 0; y <= L; y++) {
      const col = [0, 1, 2].map(k => Math.pow(base[0][k], c / 4) * Math.pow(base[1][k], m / 4) * Math.pow(base[2][k], y / 4));
      combos.push({ n: [c, m, y], col, Y: lum(...col), e: 0.0002 * (c + m + y) });
    }
    const cells = ncx * ncy, T = [R, G, B].map(src => {
      const a = new Float32Array(cells);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) a[((y / f) | 0) * ncx + ((x / f) | 0)] += src[y * nx + x];
      for (let i = 0; i < cells; i++) a[i] /= f * f;
      return a;
    });
    // black and white cells get no ink at all: the white alone makes the picture there
    let plain = null;
    if (mask) {
      const a = new Float32Array(cells); plain = new Uint8Array(cells);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) a[((y / f) | 0) * ncx + ((x / f) | 0)] += mask[y * nx + x];
      for (let i = 0; i < cells; i++) plain[i] = a[i] < 127 * f * f ? 1 : 0;
    }
    const n = [0, 1, 2].map(() => new Uint8Array(cells)), pick = new Uint16Array(cells);
    const amt = p.blend === 'dots' ? 0.85 : p.blend === 'clumps' ? 0.6 : 0, stick = p.blend === 'clumps' ? (p.stick || 0.003) : 0, gm = v => Math.pow(v, 0.45);
    const NC = combos.length, cg = new Float32Array(NC * 3);
    combos.forEach((c, i) => { for (let k = 0; k < 3; k++) cg[i * 3 + k] = gm(c.col[k]); });
    for (let y = 0; y < ncy; y++) for (let xi = 0; xi < ncx; xi++) {
      const dir = y & 1 ? -1 : 1, x = dir > 0 ? xi : ncx - 1 - xi, i = y * ncx + x;
      if (plain && plain[i]) continue;
      const t = [0, 1, 2].map(k => Math.min(1.15, Math.max(0, T[k][i])));
      const ty = Math.max(1e-3, lum(...t)), g0 = gm(t[0]), g1 = gm(t[1]), g2 = gm(t[2]);
      let best = 0, bd = 1e9;
      // clumps: changing an ink from the cell beside or above costs a little, so dots join into printable shapes
      const side = stick && xi ? combos[pick[i - dir]].n : null, up = stick && y ? combos[pick[i - ncx]].n : null;
      for (let j = 0; j < NC; j++) {
        const s = gm(Math.min(1, Math.max(floor, ty / combos[j].Y)));
        const a = cg[j * 3] * s - g0, b = cg[j * 3 + 1] * s - g1, c = cg[j * 3 + 2] * s - g2;
        let d = a * a + b * b + c * c + combos[j].e;
        if (d >= bd) continue;
        if (stick) for (let k = 0; k < 3; k++) { const v = combos[j].n[k]; if (side && side[k] !== v) d += stick; if (up && up[k] !== v) d += stick; }
        if (d < bd) { bd = d; best = j; }
      }
      pick[i] = best;
      if (amt) {
        const cb = combos[best], s = Math.min(1, Math.max(floor, ty / cb.Y));
        for (let k = 0; k < 3; k++) {
          const e = (t[k] - cb.col[k] * s) * amt, a = T[k], x1 = x + dir, x0 = x - dir;
          if (x1 >= 0 && x1 < ncx) a[i + dir] += e * 7 / 16;
          if (y + 1 < ncy) {
            if (x0 >= 0 && x0 < ncx) a[i + ncx - dir] += e * 3 / 16;
            a[i + ncx] += e * 5 / 16;
            if (x1 >= 0 && x1 < ncx) a[i + ncx + dir] += e / 16;
          }
        }
      }
    }
    if (!amt) { // flat patches: drop single specks by taking the commonest neighbour
      const src = pick.slice();
      for (let y = 0; y < ncy; y++) for (let x = 0; x < ncx; x++) {
        const cnt = new Map(); let b = src[y * ncx + x], bc = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (plain && plain[y * ncx + x]) continue;
          const xx = Math.min(ncx - 1, Math.max(0, x + dx)), yy = Math.min(ncy - 1, Math.max(0, y + dy)), v = src[yy * ncx + xx];
          const c = (cnt.get(v) || 0) + 1; cnt.set(v, c); if (c > bc) { bc = c; b = v; }
        }
        pick[y * ncx + x] = b;
      }
    }
    for (let i = 0; i < cells; i++) for (let k = 0; k < 3; k++) n[k][i] = combos[pick[i]].n[k];
    out.n = n;

    // brightness: white thickness makes up whatever the colour stack does not already block
    const at = (x, y, k) => combos[pick[y * ncx + x]].col[k];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x, u = (x + 0.5) / f - 0.5, v = (y + 0.5) / f - 0.5;
      const x0 = Math.max(0, Math.floor(u)), y0 = Math.max(0, Math.floor(v)), x1 = Math.min(ncx - 1, x0 + 1), y1 = Math.min(ncy - 1, y0 + 1);
      const a = Math.min(1, Math.max(0, u - x0)), b = Math.min(1, Math.max(0, v - y0));
      const c = [0, 1, 2].map(k => (at(x0, y0, k) * (1 - a) + at(x1, y0, k) * a) * (1 - b) + (at(x0, y1, k) * (1 - a) + at(x1, y1, k) * a) * b);
      const t = Math.min(g.tmax, Math.max(g.tmin, g.tmin - Math.log(Math.max(1e-6, Y[i] / lum(...c))) / KW));
      thick[i] = t;
      const s = Math.exp(-KW * (t - g.tmin));
      for (let k = 0; k < 3; k++) view[i * 4 + k] = enc(c[k] * s);
      view[i * 4 + 3] = 255;
    }
    return out;
  }

  // ---------- meshes ----------
  class Mesh {
    constructor(name, slot) { this.name = name; this.slot = slot; this.v = []; this.t = []; }
    get tris() { return this.t.length / 3; }
    vert(x, y, z) { this.v.push(x, y, z); return this.v.length / 3 - 1; }
    quad(a, b, c, d) { this.t.push(a, b, c, a, c, d); }
    volume() {
      const { v, t } = this; let s = 0;
      for (let i = 0; i < t.length; i += 3) {
        const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
        s += v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) - v[a + 1] * (v[b] * v[c + 2] - v[b + 2] * v[c]) + v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c]);
      }
      return s / 6;
    }
  }

  // For each 2x2x2 neighbourhood, which of its solid cubes touch face to face. Cubes that meet only
  // at an edge or corner get their own copy of the vertex, so the mesh stays watertight and manifold.
  const COMP = (() => {
    const t = new Uint8Array(256 * 8);
    for (let m = 0; m < 256; m++) {
      let id = 0; const seen = new Uint8Array(8);
      for (let s = 0; s < 8; s++) if (m >> s & 1 && !seen[s]) {
        const st = [s]; seen[s] = 1;
        while (st.length) { const c = st.pop(); t[m * 8 + c] = id; for (const b of [1, 2, 4]) { const d = c ^ b; if (m >> d & 1 && !seen[d]) { seen[d] = 1; st.push(d); } } }
        id++;
      }
    }
    return t;
  })();
  const FACES = [ // neighbour offset, four corners counter-clockwise from outside
    [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
    [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]]];

  /* Solid made of grid columns; column i is filled from level lo[i] to hi[i]. */
  function slab(name, slot, xs, ys, zs, lo, hi) {
    const M = new Mesh(name, slot), nx = xs.length - 1, ny = ys.length - 1, nz = zs.length - 1;
    const ids = new Int32Array((nx + 1) * (ny + 1) * (nz + 1) * 4);
    const occ = (x, y, z) => { if (x < 0 || y < 0 || x >= nx || y >= ny) return 0; const i = y * nx + x; return z >= lo[i] && z < hi[i] ? 1 : 0; };
    const q = [0, 0, 0, 0];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      for (let z = lo[i]; z < hi[i]; z++) for (const [d, cs] of FACES) {
        if (occ(x + d[0], y + d[1], z + d[2])) continue;
        for (let k = 0; k < 4; k++) {
          const c = cs[k], vx = x + c[0], vy = y + c[1], vz = z + c[2]; let m = 0;
          for (let b = 0; b < 8; b++) if (occ(vx - 1 + (b & 1), vy - 1 + (b >> 1 & 1), vz - 1 + (b >> 2))) m |= 1 << b;
          const self = (1 - c[0]) | (1 - c[1]) << 1 | (1 - c[2]) << 2;
          const key = ((vy * (nx + 1) + vx) * (nz + 1) + vz) * 4 + COMP[m * 8 + self];
          if (!ids[key]) ids[key] = M.vert(xs[vx], ys[vy], zs[vz]) + 1;
          q[k] = ids[key] - 1;
        }
        M.quad(q[0], q[1], q[2], q[3]);
      }
    }
    return M;
  }

  function box(name, slot, W, H, z0, z1) {
    return slab(name, slot, [0, W], [0, H], [z0, z1], [0], [1]);
  }

  /* Smooth relief from z0 up to T at each node. fullBottom repeats the grid underneath (needed to bend it). */
  function relief(name, slot, xs, ys, T, z0, fullBottom) {
    const M = new Mesh(name, slot), nx = xs.length, ny = ys.length;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) M.vert(xs[x], ys[y], T[y * nx + x]);
    for (let y = 0; y + 1 < ny; y++) for (let x = 0; x + 1 < nx; x++) {
      const a = y * nx + x, b = a + 1, c = a + nx + 1, d = a + nx;
      // split each square along the flatter diagonal
      if (Math.abs(T[a] - T[c]) <= Math.abs(T[b] - T[d])) M.t.push(a, b, c, a, c, d); else M.t.push(a, b, d, b, c, d);
    }
    const ring = [];
    for (let x = 0; x < nx - 1; x++) ring.push(x);
    for (let y = 0; y < ny - 1; y++) ring.push(y * nx + nx - 1);
    for (let x = nx - 1; x > 0; x--) ring.push((ny - 1) * nx + x);
    for (let y = ny - 1; y > 0; y--) ring.push(y * nx);
    let low;
    if (fullBottom) {
      const o = nx * ny; low = ring.map(i => i + o);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) M.vert(xs[x], ys[y], z0);
      for (let y = 0; y + 1 < ny; y++) for (let x = 0; x + 1 < nx; x++) { const a = o + y * nx + x; M.t.push(a, a + nx, a + nx + 1, a, a + nx + 1, a + 1); }
    } else {
      low = ring.map(i => M.vert(M.v[i * 3], M.v[i * 3 + 1], z0));
      const c = M.vert((xs[0] + xs[nx - 1]) / 2, (ys[0] + ys[ny - 1]) / 2, z0);
      low.forEach((a, i) => M.t.push(c, low[(i + 1) % low.length], a));
    }
    ring.forEach((a, i) => { const j = (i + 1) % ring.length; M.quad(low[i], low[j], ring[j], a); });
    return M;
  }

  /* Node positions along one axis: frame edge, a steep step, then one node per pixel centre. */
  function nodes(m0, len, m1, n) {
    const px = len / n, a = [], src = []; // src -1 = frame
    if (m0 > 0) { a.push(0, m0 - 0.05); src.push(-1, -1); } else { a.push(0); src.push(0); }
    for (let i = 0; i < n; i++) { a.push(m0 + (i + 0.5) * px); src.push(i); }
    if (m1 > 0) { a.push(m0 + len + 0.05, m0 + len + m1); src.push(-1, -1); } else { a.push(m0 + len); src.push(n - 1); }
    return { a: a.map(r4), src };
  }
  function edges(m0, len, m1, n) {
    const a = [], src = [];
    if (m0 > 0) { a.push(0); src.push(-1); }
    for (let i = 0; i < n; i++) { a.push(m0 + i * len / n); src.push(i); }
    a.push(m0 + len);
    if (m1 > 0) { a.push(m0 + len + m1); src.push(-1); }
    return { a: a.map(r4), src };
  }

  function build(an, p) {
    const { g } = an, m = p.margins, parts = [];
    // A colour panel prints picture-side down, so left and right swap in the file.
    const ml = g.color ? m.r : m.l, mr = g.color ? m.l : m.r, flip = g.color;
    const X = nodes(ml, p.w, mr, g.nx), Yn = nodes(m.b, p.h, m.t, g.ny), nx = X.a.length;
    const T = new Float64Array(nx * Yn.a.length);
    Yn.src.forEach((sy, y) => X.src.forEach((sx, x) => {
      T[y * nx + x] = sx < 0 || sy < 0 ? g.frame : r4(an.thick[(g.ny - 1 - sy) * g.nx + (flip ? g.nx - 1 - sx : sx)]);
    }));
    if (g.color) {
      parts.push(box('White front', 4, g.W, g.H, 0, SKIN));
      const ex = edges(ml, p.w, mr, g.ncx), ey = edges(m.b, p.h, m.t, g.ncy), cx = ex.src.length, L = g.L;
      const zero = new Uint8Array(cx * ey.src.length), full = zero.map(() => L);
      ['Cyan', 'Magenta', 'Yellow'].forEach((nm, k) => {
        const h = new Uint8Array(zero.length), z0 = SKIN + k * L * LH;
        ey.src.forEach((sy, y) => ex.src.forEach((sx, x) => { if (sx >= 0 && sy >= 0) h[y * cx + x] = an.n[k][(g.ncy - 1 - sy) * g.ncx + g.ncx - 1 - sx]; }));
        const zs = Array.from({ length: L + 1 }, (_, i) => r4(z0 + i * LH));
        const ink = slab(nm, k + 1, ex.a, ey.a, zs, zero, h), fill = slab('White under ' + nm.toLowerCase(), 4, ex.a, ey.a, zs, h, full);
        if (ink.tris) parts.push(ink);
        if (fill.tris) parts.push(fill);
      });
      parts.push(relief('White picture', 4, X.a, Yn.a, T, r4(SKIN + 3 * L * LH), false));
      return { parts, size: [g.W, g.H, Math.max(g.tmax, g.frame)], upright: false };
    }
    const curved = p.shape === 'curved', upright = curved || p.stand === 'upright';
    const M = relief('White picture', 4, X.a, Yn.a, T, 0, curved);
    parts.push(M);
    let size = [g.W, g.H, Math.max(g.tmax, g.frame)];
    if (upright) {
      const v = M.v, a = curved ? p.angle * Math.PI / 180 : 0, R = curved ? g.W / a : 0;
      let mn = [1e9, 1e9], mx = [-1e9, -1e9];
      for (let i = 0; i < v.length; i += 3) {
        const x = v[i], y = v[i + 1], z = v[i + 2]; let X2 = x, Y2 = -z;
        if (curved) { const th = (x / g.W - 0.5) * a; X2 = (R + z) * Math.sin(th); Y2 = -(R + z) * Math.cos(th); }
        v[i] = X2; v[i + 1] = Y2; v[i + 2] = y;
        mn = [Math.min(mn[0], X2), Math.min(mn[1], Y2)]; mx = [Math.max(mx[0], X2), Math.max(mx[1], Y2)];
      }
      for (let i = 0; i < v.length; i += 3) { v[i] -= mn[0]; v[i + 1] -= mn[1]; }
      size = [mx[0] - mn[0], mx[1] - mn[1], g.H];
    }
    return { parts, size, upright };
  }

  /* Problems that would stop or spoil a print, checked before anything is built. */
  function problems(p) {
    const g = layout(p), out = [];
    if (g.color) {
      if (Math.max(g.W, g.H) > 240 || Math.min(g.W, g.H) > 200) out.push('Too big: a color panel has to leave room for the prime tower. Keep one side under 200 mm and the other under 240 mm.');
    } else if (p.shape === 'curved') {
      const a = p.angle * Math.PI / 180, R = g.W / a, w = a >= Math.PI ? 2 * (R + g.tmax) : 2 * (R + g.tmax) * Math.sin(a / 2);
      if (w > 240 || g.H > 240) out.push('Too big for the 256 mm bed. Make it smaller or bend it further.');
      if (R < 15) out.push('The bend is too tight at this size. Lower the curve angle or make the photo wider.');
    } else if (Math.max(g.W, g.H) > 240) out.push('Too big for the 256 mm bed. Keep both sides under 240 mm.');
    return out;
  }

  // ---------- 3MF ----------
  const esc = s => String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  function projectSettings(S, p, b, pos) {
    const c = JSON.parse(JSON.stringify(S.base)), color = p.mode === 'color';
    for (const k in S.filament) c[k] = [0, 1, 2, 3].map(() => S.filament[k][0]);
    Object.assign(c, {
      print_settings_id: color ? '0.10mm Color Lithophane' : '0.10mm Lithophane', from: 'project', name: 'project_settings', version: '2.3.0.0',
      filament_settings_id: [0, 1, 2, 3].map(() => 'Flashforge PLA Basic @FF C5'), filament_type: ['PLA', 'PLA', 'PLA', 'PLA'],
      filament_colour: [...p.inks, '#FFFFFF'],
      flush_volumes_matrix: Array(16).fill('0'), flush_volumes_vector: Array(8).fill('140'),
      layer_height: '0.1', initial_layer_print_height: '0.2',
      wall_loops: b.upright ? '10' : '1', sparse_infill_density: '100%', sparse_infill_pattern: 'rectilinear',
      top_surface_pattern: 'monotonic', bottom_surface_pattern: 'monotonic', ironing_type: 'no ironing', small_perimeter_speed: color ? '100' : c.small_perimeter_speed,
      enable_support: '0', enable_prime_tower: color ? '1' : '0', brim_type: b.upright ? 'outer_only' : 'no_brim', brim_width: b.upright ? '6' : '0',
      wipe_tower_x: [String(pos.tower[0])], wipe_tower_y: [String(pos.tower[1])],
    });
    return JSON.stringify(c, null, 1);
  }

  function place(b, color) {
    const [w, h] = b.size; let x = BED / 2 - w / 2, y = BED / 2 - h / 2; const T = 42; // tower + brim + clearance
    let tower = [15, 110];
    if (color) {
      if (w <= 200) { x = Math.max(x, T + 4); tower = [12, r4(BED / 2 - 12)]; }
      else { y = Math.max(y, T + 4); tower = [r4(BED / 2 - 12), 12]; }
    }
    return { x: r4(x), y: r4(y), tower };
  }

  function make3MF(b, p, S, progress) {
    const name = esc(p.name || 'Lithophane'), pos = place(b, p.mode === 'color'), chunks = [];
    const zip = new fflate.Zip((e, d) => { if (e) throw e; chunks.push(d); });
    const te = new TextEncoder();
    const add = (path, text) => { const f = new fflate.ZipDeflate(path, { level: 6 }); zip.add(f); f.push(te.encode(text), true); };
    add('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>');
    add('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>');
    const model = new fflate.ZipDeflate('3D/3dmodel.model', { level: 6 }); zip.add(model);
    let buf = [], len = 0; const put = s => { buf.push(s); len += s.length; if (len > 262144) { model.push(te.encode(buf.join('')), false); buf = []; len = 0; } };
    put('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<metadata name="Application">BambuStudio-2.3.0</metadata>\n<metadata name="Title">' + name + '</metadata>\n<resources>\n');
    const total = b.parts.reduce((s, m) => s + m.tris, 0); let done = 0;
    b.parts.forEach((m, i) => {
      put(`<object id="${i + 1}" type="model" name="${esc(m.name)}"><mesh><vertices>\n`);
      for (let k = 0; k < m.v.length; k += 3) put(`<vertex x="${r4(m.v[k])}" y="${r4(m.v[k + 1])}" z="${r4(m.v[k + 2])}"/>`);
      put('</vertices><triangles>\n');
      for (let k = 0; k < m.t.length; k += 3) { put(`<triangle v1="${m.t[k]}" v2="${m.t[k + 1]}" v3="${m.t[k + 2]}"/>`); if (!(++done & 65535) && progress) progress(done / total); }
      put('</triangles></mesh></object>\n');
    });
    const id = b.parts.length + 1;
    put(`<object id="${id}" type="model" name="${name}"><components>${b.parts.map((_, i) => `<component objectid="${i + 1}"/>`).join('')}</components></object>\n</resources>\n<build><item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${pos.x} ${pos.y} 0" printable="1"/></build>\n</model>`);
    model.push(te.encode(buf.join('')), true);
    add('Metadata/model_settings.config', `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <object id="${id}">\n    <metadata key="name" value="${name}"/>\n    <metadata key="extruder" value="4"/>\n` +
      b.parts.map((m, i) => `    <part id="${i + 1}" subtype="normal_part">\n      <metadata key="name" value="${esc(m.name)}"/>\n      <metadata key="extruder" value="${m.slot}"/>\n    </part>\n`).join('') +
      `  </object>\n  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value=""/>\n    <metadata key="locked" value="false"/>\n    <model_instance>\n      <metadata key="object_id" value="${id}"/>\n      <metadata key="instance_id" value="0"/>\n    </model_instance>\n  </plate>\n</config>\n`);
    add('Metadata/project_settings.config', projectSettings(S, p, b, pos));
    zip.end();
    return chunks;
  }

  /* Plastic used, from the thickness map (no mesh needed). */
  function stats(an, p) {
    const { g } = an, pxA = (p.w / g.nx) * (p.h / g.ny); let vol = 0;
    for (const t of an.thick) vol += t * pxA;
    vol += (g.W * g.H - p.w * p.h) * g.frame;
    let ink = [0, 0, 0];
    if (an.n) ink = an.n.map(a => { let s = 0; for (const v of a) s += v; return s * LH * (p.w / g.ncx) * (p.h / g.ncy); });
    let edge = 0; // metres of outline around the ink patches, all layers together: small patches are slow to print
    if (an.n) for (const a of an.n) for (let y = 0; y < g.ncy; y++) for (let x = 0; x < g.ncx; x++) {
      const i = y * g.ncx + x; if (x) edge += Math.abs(a[i] - a[i - 1]); if (y) edge += Math.abs(a[i] - a[i - g.ncx]);
    }
    edge *= p.cell / 1000;
    const top = Math.max(g.tmax, g.frame), upright = !g.color && (p.shape === 'curved' || p.stand === 'upright');
    return { grams: vol * 0.00124, ink: ink.map(v => v * 0.00124), layers: Math.round(((upright ? g.H : top) - 0.2) / LH) + 1, size: [g.W, g.H, top], tmin: g.tmin, tmax: g.tmax, colorLayers: 3 * g.L, edge, upright };
  }

  const api = { layout, analyze, build, make3MF, problems, stats, Mesh };
  if (NODE) module.exports = api; else root.Litho = api;
})(typeof self !== 'undefined' ? self : this);
