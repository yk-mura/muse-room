// Writes ../design/assets_sheet.html: every asset on a parchment card, grouped.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'manifest.json'), 'utf8'));
const groups = {};
for (const [n, v] of Object.entries(m)) (groups[v.group] ||= []).push([n, v]);
const order = ['部屋・床', '家具', '家具の状態', '壁かけ', 'キャラのきまり', '見本キャラ', '見本キャラの色ちがい', '吹き出し', 'アイコン'];
const zoom = g => (g === 'キャラのきまり' || g === '見本キャラ' || g === '見本キャラの色ちがい' || g === '吹き出し' || g === 'アイコン') ? 2 : 1;
const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><style>
@font-face{font-family:Dot;src:url(../fonts/DotGothic16-Regular.ttf)}
body{margin:0;padding:40px;background:#E9D7B4;font-family:Dot;color:#3A2820}
h1{font-size:36px;margin:0 0 8px;font-weight:normal}
p.rule{font-size:14px;line-height:1.8;margin:0 0 28px;color:#6E5240}
section{background:#F6E8CC;border:4px solid #3A2820;box-shadow:inset 0 0 0 4px #E3C493;padding:24px 28px;margin-bottom:32px;
 clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px)}
h2{font-size:24px;margin:0 0 16px;font-weight:normal}
.grid{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end}
.card{background:#FFF8E8;border:2px solid #C9A57A;padding:12px 14px;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:120px}
.card img{image-rendering:pixelated;display:block}
.n{font-size:13px}.l{font-size:11px;color:#7A5A44;max-width:220px;text-align:center}
</style><body>
<h1>アバターが暮らす部屋　ドット絵素材シート</h1>
<p class="rule">・ドット絵の1マス（1ドット）＝2px で書き出し。拡大は整数倍で、ぼかさずに（image-rendering: pixelated）<br>
・床タイル1マス＝横64×縦32px（32×16ドット）　・素材の下端（黒い縁の1ドット上）＝床に接する位置　・名前の「2x1」＝床を何マス使うか<br>
・家具とキャラは右向き。反対向きは左右反転　・壁かけは右奥の壁用（左の壁は左右反転）　・キャラ・吹き出し・アイコンはこのシートだけ2倍表示<br>・住人はユーザーの Muse アバターをドット絵にしたもの。マヌルネコはその見本</p>
${order.map(g => `<section><h2>${g}</h2><div class="grid">${groups[g].map(([n, v]) => `<div class="card"${v.kind==='overlay'?' style="background:#B98A5C"':''}><img src="../assets/${n}.png" width="${v.w * 2 * zoom(g)}" height="${v.h * 2 * zoom(g)}"><div class="n">${n}</div><div class="l">${v.label}${v.foot ? '・' + v.foot.join('×') + 'マス' : ''}</div></div>`).join('')}</div></section>`).join('')}
</body></html>`;
fs.mkdirSync(path.join(ROOT, 'design'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'design', 'assets_sheet.html'), html);
console.log('sheet written');
