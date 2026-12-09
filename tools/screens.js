// Writes the five pixel-art screen mockups (390x844) as HTML into ../screens
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const M = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'manifest.json'), 'utf8'));
const OUT = path.join(ROOT, 'design', 'screens');
fs.mkdirSync(OUT, { recursive: true });

const D = 1.5;            // CSS px per dot inside the room (=3 device px at 2x)
const ROOM_X = 1.5, A = '../../assets/';
const P = (a, b, z = 0) => [129 + (a - b) * 16, 81 + (a + b) * 8 - z];

function layerKey(it) {
  if (it.k !== undefined) return it.k;
  const m = M[it.n];
  if (m.kind === 'wall') return -100;
  if (it.n === 'rug_2x2') return -50;
  if (it.n === 'sunlight_2x1') return -49;
  if (it.n.startsWith('tile_')) return -48;
  if (m.kind === 'character') return it.a + it.b + .01;
  return it.a + m.foot[0] / 2 + it.b + m.foot[1] / 2;
}
function img(n, xDots, yDots, scale, extra = '') {
  const m = M[n];
  return `<img src="${A}${n}.png" style="left:${(xDots * scale).toFixed(2)}px;top:${(yDots * scale).toFixed(2)}px;width:${m.w * scale}px;height:${m.h * scale}px;${extra}">`;
}
function room(items, y, opts = {}) {
  let h = img('room_8x8', 0, 0, D);
  if (opts.grid) h += img('grid_overlay_8x8', 0, 0, D, 'opacity:.75');
  for (const it of [...items].sort((p, q) => layerKey(p) - layerKey(q))) {
    const m = M[it.n], [x, yy] = P(it.a, it.b, it.z || 0);
    if (m.kind === 'character') {
      const [ax, ay] = m.anchor, [bx, by] = m.bubble_at, B = M[it.bubble || 'bubble_nya'];
      h += img(it.n, x - ax, yy - ay, D, it.style || '');
      if (it.bubble) h += `<div class="bub">${img(it.bubble, x - ax + bx, yy - ay + by - B.h, D)}</div>`;
    } else {
      h += img(it.n, x - (m.foot[1] * 16 + 1), yy - (it.n === 'room_8x8' ? 0 : m.H + 1), D, it.style || '');
    }
  }
  return `<div class="room" style="left:${ROOM_X}px;top:${y}px">${h}</div>`;
}
const icon = (n, s = 2) => `<img class="ic" src="${A}${n}.png" style="width:${14 * s}px;height:${14 * s}px">`;
const win = (x, y, w, h, inner, cls = '') => `<div class="win ${cls}" style="left:${x}px;top:${y}px;${w ? `width:${w}px;` : ''}${h ? `height:${h}px;` : ''}">${inner}</div>`;
const gauge = (v, n = 10, col = '#E8726A') => `<span class="gauge">${Array.from({ length: n }, (_, i) => `<i style="background:${i < v ? col : '#F8EEDA'}"></i>`).join('')}</span>`;

const CSS = `
@font-face{font-family:Dot;src:url(../../fonts/DotGothic16-Regular.ttf)}
*{box-sizing:border-box}
body{margin:0;width:390px;height:844px;overflow:hidden;font-family:Dot;color:#3A2820;position:relative;
 background-color:#F2E0BC;background-image:repeating-conic-gradient(#EEDAB2 0 25%,transparent 0 50%);background-size:12px 12px}
img{image-rendering:pixelated;position:absolute;display:block}
.room{position:absolute;width:387px;height:324px}
.bub{animation:none}
.status{position:absolute;left:28px;top:14px;font-size:16px}
.home{position:absolute;left:128px;top:830px;width:134px;height:5px;background:#3A2820}
.win{position:absolute;background:#FFF4DC;border:3px solid #3A2820;box-shadow:inset 0 0 0 3px #E8C48E;padding:10px 14px;
 clip-path:polygon(4px 0,calc(100% - 4px) 0,100% 4px,100% calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,0 calc(100% - 4px),0 4px)}
.win.dark{background:#3A2C4E;color:#FFF4DC;box-shadow:inset 0 0 0 3px #6E5C8E}
.win.hot{background:#F08F76;color:#FFF;box-shadow:inset 0 0 0 3px #F8B9A6}
.row{display:flex;align-items:center;gap:8px}
.ic{position:static;display:inline-block}
.t16{font-size:16px;line-height:24px}.t12{font-size:12px;line-height:18px}.t24{font-size:24px;line-height:32px}
.cmd{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px}
.cmd div{display:flex;align-items:center;gap:6px;font-size:16px;line-height:28px;padding-left:18px;position:relative}
.cmd div.on::before{content:'▶';position:absolute;left:0;font-size:12px;color:#E0453E}
.gauge{display:inline-flex;gap:2px;vertical-align:middle}.gauge i{display:block;width:9px;height:12px;border:2px solid #3A2820}
.next{position:absolute;right:14px;bottom:6px;font-size:12px;color:#E0453E}
.tabs{display:flex;gap:6px;margin:8px 0 10px}.tabs span{font-size:12px;padding:3px 10px;border:2px solid #3A2820;background:#FFF8E8}.tabs span.on{background:#3A2C4E;color:#FFF4DC}
.cat{display:grid;grid-template-columns:repeat(4,78px);gap:8px}
.slot{height:96px;background:#FFF8E8;border:2px solid #C9A57A;position:relative;font-size:12px;text-align:center}
.slot.on{border:3px solid #E0453E;background:#FFEFD8}
.slot .th{position:absolute;left:0;right:0;top:4px;height:64px}
.slot .nm{position:absolute;left:0;right:0;bottom:6px}
.dim{position:absolute;inset:0;background:rgba(40,26,20,.5)}
`;
const page = (title, body) => `<!doctype html><html lang="ja"><meta charset="utf-8"><title>${title}</title><style>${CSS}</style><body>
<div class="status">9:41</div>${body}<div class="home"></div></body></html>`;

const BASE = [
  { n: 'clock_wall', a: 5.4, b: 0, z: 50 }, { n: 'catwalk_shelf_wall', a: 6.6, b: 0, z: 44 },
  { n: 'rug_2x2', a: 2, b: 2 }, { n: 'sunlight_2x1', a: 2.4, b: .6 },
  { n: 'bookshelf_2x1', a: 0, b: 0 }, { n: 'cat_tower_1x1', a: 0, b: 3 }, { n: 'bed_2x1', a: 5, b: 0 }, { n: 'plant_1x1', a: 7, b: 0 },
  { n: 'cat_bed_1x1', a: 2, b: 2 }, { n: 'cardboard_box_1x1', a: 4, b: 4 }, { n: 'food_bowl_1x1', a: 6, b: 3 }, { n: 'water_bowl_1x1', a: 7, b: 3 },
  { n: 'sofa_2x1', a: 2, b: 6 }, { n: 'floor_lamp_1x1', a: 1, b: 6 }, { n: 'scratcher_1x1', a: 7, b: 5 }, { n: 'yarn_ball_1x1', a: 4, b: 6 },
];
const topBar = (left, right) => win(10, 44, null, null, left) + (right ? `<div style="position:absolute;right:10px;top:44px">${right}</div>` : '');
const rightWin = (inner, cls = '') => `<div class="win ${cls}" style="position:relative">${inner}</div>`;

// ---------- 01 view ----------
const hud = win(10, 690, 370, 104, `<div class="t12" style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px">
 <div class="row">${icon('icon_food', 1.5)}おなか ${gauge(7, 8)}</div><div class="row">${icon('icon_moon', 1.5)}ねむけ ${gauge(3, 8, '#6A7FC4')}</div>
 <div class="row">${icon('icon_yarn', 1.5)}あそび ${gauge(8, 8, '#F7B23A')}</div><div class="row">${icon('icon_heart', 1.5)}なでて ${gauge(5, 8, '#E8726A')}</div></div>`);
const v01 = topBar(`<div class="row t16">${icon('icon_paw')}マヌ <span class="t12">なつきLv.3</span></div>`, rightWin(`<div class="row t16">${icon('icon_sun')}ひる 14:20</div>`)) +
  room([...BASE, { n: 'cat_loaf', a: 3.4, b: 1.1, bubble: 'bubble_note' }], 104) +
  win(10, 440, 370, 100, `<div class="t16">マヌは ひなたで<br>まるくなっている。</div><div class="t12" style="color:#7A5A44;margin-top:4px">タップで なでる・ながおしで きもちを みる</div><div class="next">▼</div>`) +
  win(10, 552, 370, 126, `<div class="cmd"><div class="on">${icon('icon_food')}ごはん</div><div>${icon('icon_treat')}おやつ</div><div>${icon('icon_toy')}ねこじゃらし</div><div>${icon('icon_edit')}もようがえ</div></div>`) + hud;
fs.writeFileSync(path.join(OUT, '01_view.html'), page('01_view', v01));

// ---------- 02 edit ----------
{
  const items = [...BASE, { n: 'tile_ok_1x1', a: 2, b: 6 }, { n: 'tile_ok_1x1', a: 3, b: 6 }, { n: 'cat_sit', a: 4.6, b: 2.4 }];
  const [sx, sy] = P(2, 6, 0); // sofa footprint top corner
  const tbX = ROOM_X + (sx - 16 + 32) * D - 64, tbY = 92 + (sy - 30) * D - 50;
  const slots = [['cat_tower_1x1', 'タワー', .5], ['scratcher_1x1', 'つめとぎ', 1], ['cat_bed_1x1', 'ねこベッド', 1], ['cardboard_box_1x1', 'ダンボール', 1],
    ['food_bowl_1x1', 'ごはんざら', 1], ['litter_box_1x1', 'トイレ', 1], ['sofa_2x1', 'ソファ', 1], ['plant_1x1', 'かんようしょくぶつ', 1]];
  const slot = ([n, l, s], i) => { const m = M[n]; const w = m.w * s * 2 / 2, h = m.h * s * 2 / 2; return `<div class="slot${i === 6 ? ' on' : ''}"><div class="th"><img src="${A}${n}.png" style="left:${(78 - 4 - w) / 2}px;top:${64 - h}px;width:${w}px;height:${h}px"></div><div class="nm">${l.length > 6 ? `<span style="font-size:10px">${l}</span>` : l}</div></div>`; };
  const v02 = topBar(`<div class="row t16">${icon('icon_back')}もようがえ</div>`, rightWin(`<div class="t16">▶ かんりょう</div>`, 'hot')) +
    room(items, 92) +
    win(tbX, tbY, null, null, `<div class="row">${icon('icon_rotate')}${icon('icon_trash')}${icon('icon_check')}</div>`) +
    win(0, 432, 390, 412, `<div class="row t16" style="justify-content:space-between"><span>かぐカタログ</span><span class="t12" style="color:#7A5A44">ドラッグして へやに おく</span></div>
    <div class="tabs"><span class="on">すべて</span><span>ねこよう</span><span>かぐ</span><span>かべ</span></div>
    <div class="cat">${slots.map(slot).join('')}</div>`);
  fs.writeFileSync(path.join(OUT, '02_edit.html'), page('02_edit', v02));
}

// ---------- 03 placing ----------
{
  const items = BASE.filter(i => i.n !== 'yarn_ball_1x1').concat([
    { n: 'tile_ok_1x1', a: 5, b: 2 }, { n: 'tile_ng_1x1', a: 4, b: 4, k: 9.5 },
    { n: 'cat_tower_1x1', a: 5, b: 2, z: 5, k: 7.6, style: 'opacity:.8;filter:drop-shadow(0 6px 0 rgba(58,40,32,.25))' },
    { n: 'cat_groom', a: 3.4, b: 1.1 }]);
  const v03 = topBar(`<div class="row t16">${icon('icon_back')}はいちちゅう…</div>`,
      rightWin(`<div class="row t12"><i style="display:block;width:12px;height:12px;background:#6FD39A;border:2px solid #2E9A5C"></i>おける <i style="display:block;width:12px;height:12px;background:#F07C7C;border:2px solid #C83E3E"></i>おけない</div>`)) +
    `<div style="position:absolute;inset:0">${room(items, 104, { grid: true })}</div>` +
    win(10, 440, 370, 100, `<div class="t16">ここに おけるよ！</div><div class="t12" style="color:#7A5A44;margin-top:4px">ゆびを はなすと おきます。<br>あかい マスには おけません。</div><div class="next">▼</div>`) +
    win(0, 760, 390, 84, `<div class="t12" style="text-align:center;color:#7A5A44;margin-top:6px">かぐカタログ（ドラッグちゅうは たたむ）</div>`);
  fs.writeFileSync(path.join(OUT, '03_placing.html'), page('03_placing', v03));
}

// ---------- 04 status ----------
{
  const base = topBar(`<div class="row t16">${icon('icon_paw')}マヌ <span class="t12">なつきLv.3</span></div>`, rightWin(`<div class="row t16">${icon('icon_sun')}ひる 14:20</div>`)) +
    room([...BASE, { n: 'cat_sit', a: 3.4, b: 1.1, bubble: 'bubble_heart' }], 104) +
    win(10, 552, 370, 126, `<div class="cmd"><div class="on">${icon('icon_food')}ごはん</div><div>${icon('icon_treat')}おやつ</div><div>${icon('icon_toy')}ねこじゃらし</div><div>${icon('icon_edit')}もようがえ</div></div>`);
  const g = (ic, l, v, col) => `<div class="row t16" style="justify-content:space-between;margin:6px 0"><span class="row">${icon(ic)}${l}</span><span class="row">${gauge(v, 10, col)}<span class="t12" style="width:34px;text-align:right">${v * 10}%</span></span></div>`;
  const v04 = base + `<div class="dim"></div>` + win(20, 150, 350, null, `
    <div class="row" style="gap:14px"><div style="position:relative;width:76px;height:60px;background:#F2E0BC;border:2px solid #C9A57A">${img('cat_sit_normal', 2, 2, 2)}</div>
    <div><div class="t24">マヌ</div><div class="t12" style="color:#7A5A44">マヌルネコ・ふつう</div><div class="t12">なつき Lv.3 <span style="color:#E8726A">♥♥♥♡♡</span></div></div></div>
    <div style="border-top:2px dashed #C9A57A;margin:12px 0 6px"></div>
    ${g('icon_food', 'おなか', 7, '#E8726A')}${g('icon_moon', 'ねむけ', 3, '#6A7FC4')}${g('icon_yarn', 'あそびたい', 9, '#F7B23A')}${g('icon_heart', 'なでてほしい', 5, '#E8726A')}
    <div class="win dark" style="position:relative;margin-top:12px"><div class="t12">いまは あそびたい きぶん。<br>ねこじゃらしで あそんであげよう！</div></div>
    <div class="win hot" style="position:relative;margin-top:12px;text-align:center"><div class="t16">▶ とじる</div></div>
    <div class="t12" style="text-align:right;color:#A0866E;margin-top:10px">へやID room_7k3q9x2m4p8w</div>`);
  fs.writeFileSync(path.join(OUT, '04_status.html'), page('04_status', v04));
}

// ---------- 05 setup ----------
{
  const coat = (k, l, on) => `<div class="win${on ? ' hot' : ''}" style="position:relative;width:112px;height:118px;padding:8px">
    <div style="position:relative;height:72px">${img('cat_sit_' + k, (104 - 68) / 2 / 2 + 2, 6, 2)}</div><div class="t16" style="text-align:center">${on ? '▶' : ''}${l}</div></div>`;
  const v05 = win(10, 48, 370, null, `<div class="t24" style="text-align:center">アバターが ひっこしてきた！</div><div class="t12" style="text-align:center;color:#7A5A44">Museの アバターを ドットえに したよ</div>`) +
    `<div style="position:absolute;left:75px;top:150px;width:240px;height:200px">
      <div style="position:absolute;left:44px;top:144px;width:152px;height:28px;background:#E3C493;border-radius:50%"></div>
      ${img('cat_sit_normal', 13, 13.5, 4)}</div>` +
    win(10, 372, 370, null, `<div class="row" style="justify-content:space-between"><div><div class="t12" style="color:#7A5A44">なまえ</div><div class="t24">マヌ<span style="color:#E0453E">_</span></div></div><div class="row t12" style="border:2px solid #C9A57A;padding:4px 8px;background:#FFF8E8;gap:4px">${icon('icon_rotate')}つくりなおす</div></div>`) +
    win(10, 472, 370, null, `<div class="t12" style="color:#7A5A44;margin-bottom:8px">いろちがい</div><div class="row" style="gap:8px">${coat('normal', 'ふつう', true)}${coat('winter', 'ふゆげ')}${coat('summer', 'なつげ')}</div>`) +
    win(10, 720, 370, null, `<div class="t24" style="text-align:center">▶ このこと くらす</div>`, 'hot');
  fs.writeFileSync(path.join(OUT, '05_setup.html'), page('05_setup', v05));
}
console.log('screens written');
