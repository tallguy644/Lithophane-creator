{
const $ = id => document.getElementById(id);
const SETTINGS = JSON.parse($('s-settings').textContent);
const DEF = { mode: 'color', size: 'small', turn: false, w: 98, h: 148, shape: 'lying', brightness: 0, contrast: 0, saturation: 15, levels: 4, blend: 'clumps', cell: 0.8, depth: { color: 2.2, white: 2.2 }, inks: ['#0086D6', '#EC008C', '#F4EE2A'], name: 'Lithophane' };
// Light boxes: panel size, thickness at the edge, and how much of each edge the box covers.
// The V2 sizes were measured from the LightboxV2 3MF files: 4 mm between the front clips and the ledge,
// so panels are 3.9 mm (one layer of play), and 0.6 mm side play.
const BOXES = {
  small: { name: 'Small', w: 106, h: 156, t: 3.9, m: { l: 4, r: 4, t: 4, b: 4 } },
  medium: { name: 'Medium', w: 156, h: 156, t: 3.9, m: { l: 4, r: 4, t: 4, b: 4 } },
  large: { name: 'Large', w: 156, h: 207, t: 3.9, m: { l: 4, r: 4, t: 4, b: 4 } }
};
let S = structuredClone(DEF);
try { const o = JSON.parse(localStorage.getItem('litho') || '{}'); for (const k in DEF) if (typeof o[k] === typeof DEF[k]) S[k] = o[k]; } catch {}
if (!BOXES[S.size]) S.size = 'small';
if (S.shape !== 'upright') S.shape = 'lying';
function theBox() {
  const b = BOXES[S.size];
  return S.turn && b.w !== b.h ? { ...b, w: b.h, h: b.w, m: { l: b.m.b, t: b.m.l, r: b.m.t, b: b.m.r } } : b;
}
const keep = () => { try { localStorage.setItem('litho', JSON.stringify(S)); } catch {} };

// ---- photo and where it sits
let photo = null, isSample = true, view = 'on', last = null;
let parts = false, tool = 'color', mask = null, small = null; const past = [], REACH = { color: 10, tap: 10 };
const pos = { x: 0, y: 0, zoom: 1, rot: 0 };   // x, y: shift as a share of the picture size

function samplePhoto() {
  const c = document.createElement('canvas'), W = c.width = 1000, H = c.height = 1400, g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 1000);
  [[0, '#24408e'], [.35, '#8a5fb0'], [.62, '#f0758a'], [.85, '#ffb45e'], [1, '#ffe9a0']].forEach(([o, k]) => sky.addColorStop(o, k));
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const sun = g.createRadialGradient(700, 880, 40, 700, 880, 380); sun.addColorStop(0, '#fffbe0'); sun.addColorStop(.22, '#fff0b0'); sun.addColorStop(1, '#ffd08000'); g.fillStyle = sun; g.fillRect(0, 400, W, 700);
  const mesa = (y, k, pts) => { g.fillStyle = k; g.beginPath(); g.moveTo(0, H); pts.forEach(([a, b]) => g.lineTo(a, y + b)); g.lineTo(W, H); g.fill(); };
  mesa(960, '#b05a86', [[0, 10], [90, 0], [110, -90], [330, -95], [360, 0], [600, 20], [640, -40], [760, -44], [790, 10], [1000, 0]]);
  mesa(1060, '#8a3a55', [[0, -60], [160, -40], [330, 10], [560, 0], [600, -100], [880, -104], [920, 0], [1000, -10]]);
  mesa(1160, '#4c2340', [[0, 0], [250, -40], [520, 10], [800, -30], [1000, 20]]);
  const cactus = (x, y, s) => { g.strokeStyle = '#1d3a35'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 34 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 260 * s); g.moveTo(x, y - 90 * s); g.lineTo(x - 75 * s, y - 90 * s); g.lineTo(x - 75 * s, y - 180 * s); g.moveTo(x, y - 120 * s); g.lineTo(x + 70 * s, y - 120 * s); g.lineTo(x + 70 * s, y - 215 * s); g.stroke(); };
  cactus(190, 1360, 1.25); cactus(840, 1300, .7);
  const balloon = (x, y, r, a, b) => {
    g.save(); g.translate(x, y); const shape = new Path2D(`M0 ${r * 1.45}C${-r * .5} ${r * 1.1} ${-r} ${r * .6} ${-r} 0A${r} ${r} 0 0 1 ${r} 0C${r} ${r * .6} ${r * .5} ${r * 1.1} 0 ${r * 1.45}Z`);
    g.save(); g.clip(shape); for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? a : b; g.beginPath(); const e = r * (1 - i / 3.5); if (e > 0) g.ellipse(0, 0, e, r * 1.6, 0, 0, 7); g.fill(); }
    const sh = g.createLinearGradient(-r, 0, r, 0); sh.addColorStop(0, '#0006'); sh.addColorStop(.6, '#fff0'); sh.addColorStop(1, '#fff5'); g.fillStyle = sh; g.fillRect(-r, -r, 2 * r, 3 * r); g.restore();
    g.fillStyle = '#5a3320'; g.fillRect(-r * .18, r * 1.62, r * .36, r * .26); g.strokeStyle = '#5a3320'; g.lineWidth = r * .03; g.beginPath(); g.moveTo(-r * .16, r * 1.35); g.lineTo(-r * .16, r * 1.65); g.moveTo(r * .16, r * 1.35); g.lineTo(r * .16, r * 1.65); g.stroke(); g.restore();
  };
  balloon(380, 400, 220, '#e8283c', '#ffd23a'); balloon(790, 270, 105, '#0a93c8', '#f7f3e6'); balloon(830, 640, 62, '#2f9e58', '#ffe06a');
  return c;
}

async function loadPhoto(file) {
  if (!file) return;
  say('Opening the photo…');
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const s = Math.min(1, 2400 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * s)); c.height = Math.max(1, Math.round(b.height * s));
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); b.close();
    photo = c; isSample = false; newMask(); Object.assign(pos, { x: 0, y: 0, zoom: 1, rot: 0 }); $('zoom').value = 1;
    const n = (file.name || '').replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_ -]+/gu, ' ').trim();
    if (n && !/^(image|img|pxl|dsc)?[\d_ -]*$/i.test(n)) { S.name = n.slice(0, 50); $('name').value = S.name; keep(); }
    say(''); sync(); refresh();
  } catch { say('That file would not open as a picture. Try a JPG or PNG. HEIC photos need converting first.', true); }
}

function params() {
  const box = theBox(), m = box.m;
  const white = S.mode === 'white', tmin = Litho.layout({ mode: S.mode, margins: m, w: 50, h: 50, cell: S.cell, levels: S.levels, depth: 1 }).tmin;
  S.w = r2(box.w - m.l - m.r); S.h = r2(box.h - m.t - m.b);
  // in a light box nothing may stick out past the edge, or the panel will not seat
  const depth = Math.min(S.depth[S.mode], r2(box.t - tmin));
  const p = { mode: S.mode, shape: 'flat', stand: S.shape === 'upright' ? 'upright' : 'lying', w: S.w, h: S.h, margins: m,
    levels: S.levels, cell: S.cell, blend: S.blend, depth, brightness: S.brightness, contrast: S.contrast, saturation: S.saturation, inks: S.inks, name: S.name.trim() || 'Lithophane' };
  p.frameT = box.t;
  return p;
}

// ---- which parts are in color: a see-through sheet over the photo, filled where color stays
function newMask() {
  const k = Math.min(1, 1000 / Math.max(photo.width, photo.height)); past.length = 0; small = null;
  mask = document.createElement('canvas'); mask.width = Math.max(1, Math.round(photo.width * k)); mask.height = Math.max(1, Math.round(photo.height * k));
}
const mg = () => mask.getContext('2d', { willReadFrequently: true });
function remember() { past.push(mg().getImageData(0, 0, mask.width, mask.height)); if (past.length > 10) past.shift(); $('undo').disabled = false; }
// where a pointer is on the mask, and how many mask pixels make a millimeter there
function spot(e) {
  const { p, g } = last, b = panel.getBoundingClientRect(), mm = g.W / b.width;
  const u = ((e.clientX - b.left) * mm - p.margins.l) / p.w * g.nx, v = ((e.clientY - b.top) * mm - p.margins.t) / p.h * g.ny;
  const s = fit(g.nx, g.ny), a = -pos.rot * Math.PI / 2, dx = (u - g.nx / 2 - pos.x * g.nx) / s, dy = (v - g.ny / 2 - pos.y * g.ny) / s, k = mask.width / photo.width;
  return { x: (dx * Math.cos(a) - dy * Math.sin(a) + photo.width / 2) * k, y: (dx * Math.sin(a) + dy * Math.cos(a) + photo.height / 2) * k, mm: g.nx / p.w / s * k, px: 1 / mm };
}
function brush(a, b) {
  const g = mg(); g.globalCompositeOperation = tool === 'gray' ? 'destination-out' : 'source-over'; g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = REACH.color * b.mm;
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x + .01, b.y); g.stroke(); g.globalCompositeOperation = 'source-over';
}
/* Fill outward from the tapped point over similar color. Tapping a part that is already in color takes it back. */
function tapFill(at) {
  const W = mask.width, H = mask.height, x0 = Math.floor(at.x), y0 = Math.floor(at.y); if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return;
  if (!small) { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.filter = 'blur(1px)'; g.drawImage(photo, 0, 0, W, H); small = g.getImageData(0, 0, W, H).data; }
  const M = mg().getImageData(0, 0, W, H), d = M.data, s = small, i0 = y0 * W + x0, on = d[i0 * 4 + 3] < 128, lim = (REACH.tap * 5) ** 2, seen = new Uint8Array(W * H), st = [i0];
  // tone counts for less than hue, so shadows and folds stay with their object
  const of = i => { const r = s[i * 4], g = s[i * 4 + 1], b = s[i * 4 + 2]; return [(r + g + b) / 3 * .6, (r - g) * .9, ((r + g) / 2 - b) * .9]; }, c0 = of(i0);
  seen[i0] = 1;
  while (st.length) {
    const i = st.pop(), x = i % W; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = on ? 255 : 0;
    for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j]) {
      seen[j] = 1; const c = of(j); if ((c[0] - c0[0]) ** 2 + (c[1] - c0[1]) ** 2 + (c[2] - c0[2]) ** 2 < lim) st.push(j);
    }
  }
  remember(); mg().putImageData(M, 0, 0);
}
function fit(nx, ny) { const t = pos.rot % 2; return Math.max(nx / (t ? photo.height : photo.width), ny / (t ? photo.width : photo.height)) * pos.zoom; }

function crop(nx, ny, image = photo) {
  const c = document.createElement('canvas'); c.width = nx; c.height = ny;
  // shrink in halves first so fine detail averages instead of sparkling
  const turned = pos.rot % 2, pw = turned ? photo.height : photo.width, ph = turned ? photo.width : photo.height;
  const s = fit(nx, ny);
  pos.x = clamp(pos.x, (pw * s / nx - 1) / 2); pos.y = clamp(pos.y, (ph * s / ny - 1) / 2);
  let src = image, k = photo.width / image.width;
  while (s * k < 0.5) { const h = document.createElement('canvas'); h.width = Math.ceil(src.width / 2); h.height = Math.ceil(src.height / 2); h.getContext('2d').drawImage(src, 0, 0, h.width, h.height); src = h; k = photo.width / h.width; }
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  g.translate(nx / 2 + pos.x * nx, ny / 2 + pos.y * ny); g.rotate(pos.rot * Math.PI / 2); g.scale(s, s);
  g.drawImage(src, -photo.width / 2, -photo.height / 2, photo.width, photo.height);
  return c;
}
const r2 = v => Math.round(v * 100) / 100;
const trouble = () => Litho.problems(params());
const clamp = (v, m) => Math.min(Math.max(0, m), Math.max(-Math.max(0, m), v));

// ---- worker
let worker = null, seq = 0; const waiting = new Map();
const got = d => { const w = waiting.get(d.id); if (!w) return; if ('progress' in d) w.progress?.(d.progress); else { waiting.delete(d.id); d.error ? w.no(new Error(d.error)) : w.yes(d); } };
try {
  const src = ['s-fflate', 's-core', 's-work'].map(i => $(i).textContent).join('\n;\n') + '\n;onmessage=e=>{try{lithoWork(e.data,m=>postMessage(m))}catch(x){postMessage({id:e.data.id,error:String(x&&x.message||x)})}};';
  worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  worker.onmessage = e => got(e.data);
  worker.onerror = () => { worker = null; for (const w of waiting.values()) run(w.msg); };
} catch { worker = null; }
function run(msg) { if (worker) worker.postMessage(msg); else setTimeout(() => { try { lithoWork(msg, got); } catch (x) { got({ id: msg.id, error: String(x) }); } }, 20); }
function ask(job, progress) {
  const p = params(), g = Litho.layout(p), c = crop(g.nx, g.ny);
  const msg = { id: ++seq, job, p, rgba: c.getContext('2d').getImageData(0, 0, g.nx, g.ny).data };
  if (parts && p.mode === 'color') { const a = crop(g.nx, g.ny, mask).getContext('2d').getImageData(0, 0, g.nx, g.ny).data; msg.mask = new Uint8Array(g.nx * g.ny); for (let i = 0; i < msg.mask.length; i++) msg.mask[i] = a[i * 4 + 3]; }
  if (job === 'make') msg.settings = SETTINGS;
  return new Promise((yes, no) => { waiting.set(msg.id, { yes, no, progress, msg }); run(msg); }).then(r => ({ ...r, p, g, crop: c }));
}

// ---- preview
let busy = false, again = false, making = false;
async function refresh() {
  if (busy) { again = true; return; }
  const bad = trouble();
  busy = true;
  try { last = await ask('view'); draw(); figures(); if (bad.length) say(bad.join(' '), true); else if ($('msg').classList.contains('bad')) say(''); }
  catch (e) { say('The preview failed: ' + e.message, true); }
  $('make').disabled = making || !!bad.length;
  busy = false; if (again) { again = false; refresh(); }
}

function draw() {
  if (!last) return;
  const { g, p, nx, ny } = last, img = document.createElement('canvas'); img.width = nx; img.height = ny;
  const ig = img.getContext('2d'); let glow = [0, 0, 0];
  if (view === 'photo') ig.drawImage(last.crop, 0, 0);
  else {
    const d = new ImageData(nx, ny), o = d.data, v = last.view, t = last.thick;
    if (view === 'on') { o.set(v); for (let i = 0; i < v.length; i += 4 * 97) for (let k = 0; k < 3; k++) glow[k] += v[i + k]; const n = Math.ceil(v.length / 388); glow = glow.map(a => a / n | 0); }
    else for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x; let a;
      if (g.color) a = [0, 1, 2].map(k => 168 + (v[i * 4 + k] - (v[i * 4] + v[i * 4 + 1] + v[i * 4 + 2]) / 3) * .22);
      else { const s = (t[y * nx + Math.min(nx - 1, x + 1)] - t[y * nx + Math.max(0, x - 1)]) + (t[Math.min(ny - 1, y + 1) * nx + x] - t[Math.max(0, y - 1) * nx + x]); const q = 160 + Math.max(-70, Math.min(70, s * 70)); a = [q, q, q]; }
      o[i * 4] = a[0]; o[i * 4 + 1] = a[1]; o[i * 4 + 2] = a[2]; o[i * 4 + 3] = 255;
    }
    ig.putImageData(d, 0, 0);
  }
  const room = $('room').getBoundingClientRect(), s = Math.min((room.width - 40) / g.W, (room.height - 40) / g.H), dpr = Math.min(2, devicePixelRatio || 1);
  if (!(s > 0)) return;
  const c = $('panel'), W = Math.round(g.W * s), H = Math.round(g.H * s); c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
  const q = c.getContext('2d'); q.scale(s * dpr, s * dpr); q.imageSmoothingQuality = 'high';
  const f = Math.round(255 * Math.pow(Math.exp(-1.05 * (g.frame - g.tmin)), 1 / 2.2));
  q.fillStyle = view === 'on' ? `rgb(${f},${f},${Math.round(f * .97)})` : '#a8a8a8'; q.fillRect(0, 0, g.W, g.H);
  q.drawImage(img, p.margins.l, p.margins.t, p.w, p.h);
  c.style.boxShadow = view === 'on' ? `0 0 90px 12px rgba(${glow},.42), 0 0 24px rgba(${glow},.5)` : '0 12px 40px #000a';
}

function figures() {
  const s = last.stats, cm3 = s.grams / 1.24;
  // fitted to sliced test panels: minutes per cm3, plus minutes per metre of ink outline, plus a guessed minute per swap
  const min = cm3 * (s.upright ? 5.5 : last.g.color ? 2.7 : 3) + s.edge * 3 + (s.colorLayers || 0), q = Math.max(1, Math.round(min / 15));
  const time = q < 4 ? q * 15 + ' min' : (q >> 2) + (['', '¼', '½', '¾'][q & 3]) + ' h';
  const n = v => +v.toFixed(1), rows = [['Panel, mm', `${n(s.size[0])} × ${n(s.size[1])}`], ['Thick, mm', `${n(s.tmin)}–${n(s.size[2])}`], ['Plastic', Math.round(s.grams) + ' g'], ['Rough time', time]];
  $('stats').innerHTML = rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
function say(t, bad) { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; }

// ---- controls
function seg(id, get, set) { $(id).onclick = e => { const b = e.target.closest('button'); if (b) { set(b.dataset.v); sync(); } }; segs.push([id, get]); }
const segs = [], RANGE = { brightness: v => v, contrast: v => v, saturation: v => v, depth: v => (+v).toFixed(1) + ' mm' };
function sync() {
  for (const [id, get] of segs) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === get());
  for (const k of ['size', 'shape', 'levels', 'blend', 'cell', 'brightness', 'contrast', 'saturation']) $(k).value = S[k];
  $('depth').value = S.depth[S.mode]; S.inks.forEach((v, i) => { $('ink' + i).value = v; }); if (document.activeElement !== $('name')) $('name').value = S.name;
  for (const k in RANGE) $(k).nextElementSibling.textContent = RANGE[k]($(k).value);
  const color = S.mode === 'color', box = theBox();
  { const p = params(); if (p.depth < S.depth[S.mode]) $('depth').nextElementSibling.textContent = p.depth.toFixed(1) + ' mm'; }
  $('depthNote').textContent = `Kept to what fits a ${box.t} mm thick panel.`;
  $('fSwap').hidden = box.w === box.h;
  $('fShape').hidden = color; $('fSat').hidden = !color; $('colorOnly').hidden = !color; $('partsBox').hidden = !color;
  const picking = color && parts; $('parts').value = parts ? 'some' : 'all'; $('paint').hidden = !picking; $('ring').hidden = true;
  $('reachL').hidden = tool === 'move'; $('reachL').firstElementChild.textContent = tool === 'tap' ? 'Color match' : 'Brush size'; $('reach').value = REACH[tool === 'tap' ? 'tap' : 'color']; $('undo').disabled = !past.length;
  $('hint').textContent = picking ? { color: 'Paint over the parts you want in color.', gray: 'Paint over color to turn it back to black and white.', tap: 'Tap something to bring back its color. Tap it again to undo it. Raise Color match to grab more.', move: 'Drag to move the photo. Your color parts move with it.' }[tool] : isSample ? 'Sample picture. Choose a photo or drop one here, then drag it into place.' : 'Drag to move the photo. Scroll or pinch to zoom.';
  $('modeNote').textContent = color ? 'Uses cyan, magenta, yellow and white PLA. Prints lying down with the picture facing the bed, so look at it from the smooth side.' : 'Uses one roll of plain white PLA. Look at it from the raised side.';
  $('shapeNote').textContent = `Panel is ${box.w} × ${box.h} mm, ${box.t} mm thick at the edge.` + (S.turn && box.w !== box.h ? ' Turned for a box lying on its side.' : '') + (!color && S.shape === 'upright' ? ' Standing up shows the finest detail but takes longer. The file adds a brim to hold it.' : '');
}
const changed = () => { params(); keep(); if (!making) say(""); sync(); refresh(); };
seg('mode', () => S.mode, v => { S.mode = v; keep(); refresh(); });
seg('view', () => view, v => { view = v; draw(); });
$('size').onchange = e => { S.turn = false; S.size = e.target.value; changed(); };
$('swap').onclick = () => { S.turn = !S.turn; changed(); };
for (const k of ['brightness', 'contrast', 'saturation']) $(k).oninput = e => { S[k] = +e.target.value; changed(); };
$('depth').oninput = e => { S.depth[S.mode] = +e.target.value; changed(); };
for (const k of ['shape', 'blend']) $(k).onchange = e => { S[k] = e.target.value; changed(); };
for (const k of ['levels', 'cell']) $(k).onchange = e => { S[k] = +e.target.value; changed(); };
S.inks.forEach((_, i) => { $('ink' + i).oninput = e => { S.inks[i] = e.target.value; changed(); }; });
$('name').oninput = e => { S.name = e.target.value; keep(); };
$('reset').onclick = () => { for (const k of ['brightness', 'contrast', 'saturation']) S[k] = DEF[k]; changed(); };
$('pick').onclick = () => $('file').click();
$('file').onchange = e => { loadPhoto(e.target.files[0]); e.target.value = ''; };
$('turn').onclick = () => { pos.rot = (pos.rot + 1) % 4; pos.x = pos.y = 0; refresh(); };
$('center').onclick = () => { Object.assign(pos, { x: 0, y: 0, zoom: 1 }); $('zoom').value = 1; refresh(); };
const zoomTo = z => { z = Math.min(6, Math.max(1, z)); pos.x *= z / pos.zoom; pos.y *= z / pos.zoom; pos.zoom = z; $('zoom').value = z; refresh(); };
$('zoom').oninput = e => zoomTo(+e.target.value);

seg('tool', () => tool, v => { tool = v; });
$('parts').onchange = e => { parts = e.target.value === 'some'; if (parts && view === 'off') view = 'on'; sync(); refresh(); };
$('reach').oninput = e => { REACH[tool === 'tap' ? 'tap' : 'color'] = +e.target.value; };
$('undo').onclick = () => { const m = past.pop(); if (m) mg().putImageData(m, 0, 0); $('undo').disabled = !past.length; refresh(); };
$('clear').onclick = () => { remember(); mg().clearRect(0, 0, mask.width, mask.height); refresh(); };
$('flip').onclick = () => { remember(); const g = mg(); g.globalCompositeOperation = 'source-out'; g.fillStyle = '#fff'; g.fillRect(0, 0, mask.width, mask.height); g.globalCompositeOperation = 'source-over'; refresh(); };
const painting = () => parts && S.mode === 'color' && tool !== 'move' && last;
function ring(e, at) { const r = $('room').getBoundingClientRect(), d = REACH.color * at.px, o = $('ring'); o.hidden = tool === 'tap'; o.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${d}px;height:${d}px`; }

const panel = $('panel'), ptr = new Map(); let gap = 0, stroke = null, tapAt = null;
const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
panel.onpointerdown = e => {
  panel.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { gap = spread(); tapAt = null; if (stroke) { stroke = null; mg().putImageData(past.pop(), 0, 0); refresh(); } return; }
  if (!painting() || e.button) return;
  const at = spot(e); if (tool === 'tap') { tapAt = [e.clientX, e.clientY, at]; return; } // filled on release, so a pinch never counts as a tap
  remember(); stroke = at; brush(at, at); ring(e, at); refresh();
};
panel.onpointerleave = () => { $('ring').hidden = true; };
panel.onpointermove = e => {
  if (painting() && ptr.size < 2) { const at = spot(e); ring(e, at); if (stroke) { brush(stroke, at); stroke = at; refresh(); } return; }
  const o = ptr.get(e.pointerId); if (!o || !last) return; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) { const n = spread(); if (gap) zoomTo(pos.zoom * n / gap); gap = n; return; }
  const k = panel.clientWidth / last.g.W; pos.x += (e.clientX - o[0]) / (S.w * k); pos.y += (e.clientY - o[1]) / (S.h * k); refresh();
};
panel.onpointerup = panel.onpointercancel = e => {
  if (tapAt && e.type === 'pointerup' && Math.hypot(e.clientX - tapAt[0], e.clientY - tapAt[1]) < 12) { tapFill(tapAt[2]); refresh(); } tapAt = null;
  ptr.delete(e.pointerId); gap = 0; stroke = null; if (e.pointerType !== 'mouse') $('ring').hidden = true; };
panel.addEventListener('wheel', e => { e.preventDefault(); zoomTo(pos.zoom * Math.exp(-e.deltaY * .0015)); }, { passive: false });
panel.onkeydown = e => { const d = { ArrowLeft: [-.01, 0], ArrowRight: [.01, 0], ArrowUp: [0, -.01], ArrowDown: [0, .01] }[e.key]; if (d) { e.preventDefault(); pos.x += d[0]; pos.y += d[1]; refresh(); } };
addEventListener('dragover', e => { e.preventDefault(); $('room').classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) $('room').classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); $('room').classList.remove('drop'); loadPhoto(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])][0]; if (f) loadPhoto(f); });

// ---- file. Every save of the same name gets the next version number.
function nextName(p) {
  const base = p.name.replace(/[^\p{L}\p{N}_ -]+/gu, ' ').trim().replace(/\s+/g, '_') || 'Lithophane', kind = p.mode === 'color' ? 'Color' : 'White', box = theBox();
  const k = [base, box.name, kind].join('_');
  let seen = {}; try { seen = JSON.parse(localStorage.getItem('litho-v') || '{}'); } catch {}
  seen = { ...seen, ...mem }; const n = (seen[k] || 0) + 1;
  return { file: `${k}_v${n}.3mf`, done() { mem[k] = n; try { localStorage.setItem('litho-v', JSON.stringify({ ...seen, [k]: n })); } catch {} } };
}
const mem = {};
$('make').onclick = async () => {
  making = true; $('make').disabled = true; say('Building the model…');
  try {
    const r = await ask('make', v => say(`Writing the file… ${Math.round(v * 100)}%`)), n = nextName(r.p);
    const after = r.p.mode === 'color' ? 'In your slicer, open it as a project so the four colors stay in their slots.' : 'In your slicer, open it as a project to keep the print settings.';
    if (window.claude?.use) {
      say('Confirm the download to save it.');
      const d = await window.claude.use('downloads');
      if (!d) { say('Downloads are not available in this view. Open the page in a browser on claude.ai and try again.', true); return; }
      await d.save({ filename: n.file, data: r.file });
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(r.file); a.download = n.file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    n.done(); say(`Saved ${n.file}. ${after}`);
  } catch (e) { say(e?.code === 'declined' ? 'Download canceled.' : 'The file could not be saved: ' + (e?.message || e), e?.code !== 'declined'); }
  finally { making = false; $('make').disabled = !!trouble().length; }
};

photo = samplePhoto(); newMask(); params(); sync(); refresh();
new ResizeObserver(() => draw()).observe($('room'));
document.fonts?.ready.then(draw);
}
