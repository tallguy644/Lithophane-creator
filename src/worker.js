/* Shared by the worker and the no-worker fallback. */
function lithoWork(d, post) {
  const an = Litho.analyze(d.rgba, d.p, d.mask), stats = Litho.stats(an, d.p);
  if (d.job === 'view') { post({ id: d.id, view: an.view, thick: an.thick, nx: an.g.nx, ny: an.g.ny, stats }); return; }
  const b = Litho.build(an, d.p);
  const chunks = Litho.make3MF(b, d.p, d.settings, v => post({ id: d.id, progress: v }));
  post({ id: d.id, file: new Blob(chunks, { type: 'model/3mf' }), stats });
}
