// node build.js  — put the parts together into index.html
const fs = require('fs'), r = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
let h = r('src/page.html');
for (const [k, f] of Object.entries({ FFLATE: 'lib/fflate.js', CORE: 'src/core.js', WORKER: 'src/worker.js', SETTINGS: 'src/settings.json', APP: 'src/app.js' }))
  h = h.replace(`/*${k}*/`, () => r(f).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'));
fs.writeFileSync(__dirname + '/index.html', h); console.log('index.html', h.length);
