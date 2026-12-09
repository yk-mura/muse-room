// Rewrites the asset table at the end of ../MUSE.md from assets/manifest.json.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'manifest.json'), 'utf8'));
const HEAD = '## 9. 素材一覧（`assets/manifest.json` と同じ内容）';
const rows = Object.entries(m).map(([n, v]) => {
  const W = { any: 'だれでも', creature: '生きもの', humanoid: '人型' };
  const uses = v.use && Object.keys(v.use).length ? Object.entries(v.use).map(([u, who]) => `${u}:${W[who]}`).join('・') : '';
  const bits = [
    v.anchor && `anchor ${v.anchor.join(',')}・bubble_at ${v.bubble_at.join(',')}`,
    uses && `使いみち ${uses}`, v.seat !== undefined && `座る高さ ${v.seat}`, v.perch && `乗れる高さ ${v.perch.join('/')}`,
    v.states && `状態 ${Object.values(v.states).map(x => '`' + x.image + '`').join('・')}`, v.state_of && `\`${v.state_of}\` の状態ちがい`,
  ].filter(Boolean);
  const extra = bits.length ? `（${bits.join('／')}）` : '';
  return `| \`${n}\` | ${v.kind} | ${v.foot ? v.foot.join('×') : '-'} | ${v.H ?? '-'} | ${v.w * 2}×${v.h * 2} | ${v.label}${extra} |`;
});
const table = [HEAD, '', '| 名前 | 種類 | 床のマス (a×b) | 高さH (ドット) | 画像サイズ (px) | 説明 |', '|---|---|---|---|---|---|', ...rows, ''].join('\n');
const file = path.join(ROOT, 'MUSE.md');
const doc = fs.readFileSync(file, 'utf8');
const i = doc.indexOf(HEAD);
fs.writeFileSync(file, (i < 0 ? doc.trimEnd() + '\n\n' : doc.slice(0, i)) + table);
console.log('MUSE.md table:', rows.length, 'rows');
