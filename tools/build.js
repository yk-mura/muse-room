// One command to rebuild everything: assets -> MUSE.md table -> sheet -> screens -> PNG renders -> all_screens overview.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const run = (...args) => execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });

run('tools/assets.js');
run('tools/doc.js');
run('tools/sheet.js');
run('tools/screens.js');

const names = ['01_view', '02_edit', '03_placing', '04_status', '05_setup'];
fs.writeFileSync(path.join(ROOT, 'design', 'all_screens.html'), `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:60px;background:#3A2820;display:flex;gap:60px;width:max-content}img{display:block;width:390px;height:844px}</style>
${names.map(n => `<img src="screens/${n}.png">`).join('')}`);

run('tools/render.js',
  ...names.map(n => `design/screens/${n}.html:390:844`),
  'design/assets_sheet.html:1500:900');
run('tools/render.js', `design/all_screens.html:${60 * 2 + 390 * 5 + 60 * 4}:964`);
console.log('build done');
