// Builds every pixel-art asset (room, furniture, sample resident = Pallas's cat, character guide, bubbles, icons) into ../assets
const fs = require('fs');
const path = require('path');
const { Cv, iso, sh, OL } = require('./pixel');

const OUT = path.join(__dirname, '..', 'assets');
fs.mkdirSync(OUT, { recursive: true });
const manifest = {};

function save(name, cv, meta, names) {
  fs.writeFileSync(path.join(OUT, name + '.png'), cv.png(2));
  fs.writeFileSync(path.join(OUT, name + '.svg'), cv.svg(2, names));
  manifest[name] = { w: cv.w, h: cv.h, ...meta };
}

// ---------- palette ----------
const WOOD = '#C98E58', LW = '#E3B57E', DW = '#8E5E3A', PINK = '#F2A7A0', ROSE = '#E0786C', MINT = '#8FCFB0',
  SKY = '#7FB6E0', CREAM = '#FFF2D6', LAV = '#B9A3E0', YEL = '#F7D06A', ROPE = '#DDBE8A', INK = '#4A3326';

// ---------- room ----------
{
  const k = iso(8, 8, 80, 6), { cv, P, pb, pa } = k;
  k.box(0, 0, -5, 8, 8, 5, '#B88A5E', { nohl: true });
  cv.lay(t => t.poly([P(0, 0), P(8, 0), P(8, 8), P(0, 8)], (x, y) => {
    const u = (x + .5 - k.ox) / 16, v = (y + .5 - k.oy) / 8, a = (u + v) / 2, b = (v - u) / 2;
    const fb = b * 4 - Math.floor(b * 4), fa = a * 1.5 - Math.floor(a * 1.5);
    if (fb < .13) return '#B98A5C';
    if (fa < .04 && (Math.floor(b * 4) + Math.floor(a * 1.5)) % 2 === 0) return '#C69868';
    return (Math.floor(a) + Math.floor(b)) % 2 ? '#DDB07C' : '#E6BE8C';
  }));
  const wallC = (s, z, R) => {
    if (z < 2.5) return R ? '#8E6340' : '#7E5636';
    if (z < 22) { const f = s * 4 - Math.floor(s * 4); if (f < .09) return R ? '#A87548' : '#966842'; return R ? '#C9956A' : '#B9875D'; }
    if (z < 24) return R ? '#EBCB9C' : '#DDBB8C';
    const f = s * 4 - Math.floor(s * 4);
    if (f < .5) { if (Math.floor(z) % 10 === 4 && Math.abs(f - .25) < .08) return R ? '#EE9F8E' : '#DE8F80'; return R ? '#FAEBD0' : '#EEDAB8'; }
    return R ? '#F2DFBF' : '#E4CBA5';
  };
  const AZ = (x, y) => { const a = ((x + .5) - k.ox) / 16; return [a, k.oy + a * 8 - (y + .5)]; };
  const BZ = (x, y) => { const b = (k.ox - (x + .5)) / 16; return [b, k.oy + b * 8 - (y + .5)]; };
  cv.lay(t => t.poly(pa(0, 0, 8, 0, 80), (x, y) => { const [b, z] = BZ(x, y); return wallC(b, z, false); }));
  cv.lay(t => t.poly(pb(0, 0, 8, 0, 80), (x, y) => { const [a, z] = AZ(x, y); return wallC(a, z, true); }));
  const sky = (z, cl) => cl ? '#FFFFFF' : z > 52 ? '#6FBCE6' : z > 42 ? '#97D0EE' : '#C3E6F5';
  const curtain = (x, y) => { const [a] = AZ(x, y); return (a * 12 - Math.floor(a * 12)) < .3 ? '#D98A86' : PINK; };
  cv.lay(t => { t.poly(pb(0, 2.05, 2.4, 24, 71), curtain); t.poly(pb(0, 4.4, 4.75, 24, 71), curtain); });
  cv.lay(t => {
    t.poly(pb(0, 2.3, 4.5, 28, 69), '#F4EBDD');
    t.poly(pb(0, 2.42, 4.38, 32, 65), (x, y) => {
      const [a, z] = AZ(x, y);
      const cl = ((a - 2.9) / .3) ** 2 + ((z - 56) / 2.6) ** 2 < 1 || ((a - 3.15) / .32) ** 2 + ((z - 54.5) / 2.4) ** 2 < 1 || ((a - 3.95) / .28) ** 2 + ((z - 41) / 2) ** 2 < 1;
      return sky(z, cl);
    });
    const l1 = P(3.4, 0, 32), l2 = P(3.4, 0, 65); t.line(l1[0], l1[1], l2[0], l2[1], '#F4EBDD');
    const h1 = P(2.42, 0, 48), h2 = P(4.38, 0, 48); t.line(h1[0], h1[1], h2[0], h2[1], '#F4EBDD');
  });
  { const r1 = P(1.95, 0, 73), r2 = P(4.85, 0, 73); cv.lay(t => t.line(r1[0], r1[1], r2[0], r2[1], DW), null); }
  k.box(2.2, 0, 26, 2.4, .24, 3, '#F4EBDD', { nohl: true });
  cv.lay(t => {
    t.poly(pa(0, 1.7, 3.3, 33, 68), '#F4EBDD');
    t.poly(pa(0, 1.82, 3.18, 37, 64), (x, y) => { const [b, z] = BZ(x, y); return sky(z, ((b - 2.2) / .3) ** 2 + ((z - 56) / 2.2) ** 2 < 1); });
    const m1 = P(0, 2.5, 37), m2 = P(0, 2.5, 64); t.line(m1[0], m1[1], m2[0], m2[1], '#F4EBDD');
  });
  cv.lay(t => {
    t.poly(pa(0, 5.2, 6.6, 0, 50), (x, y) => { const [b, z] = BZ(x, y); const inP = (b > 5.35 && b < 6.45) && ((z > 4 && z < 24) || (z > 28 && z < 46)); return inP ? '#B57E4C' : '#C99561'; });
    const kn = P(0, 5.45, 25); t.rect(kn[0] - 1, kn[1] - 1, 2, 2, YEL);
  });
  save('room_8x8', cv, { kind: 'room', foot: [8, 8], H: 80, label: '部屋の土台', group: '部屋・床' }, { '#6FBCE6': 'window_sky', '#97D0EE': 'window_sky', '#C3E6F5': 'window_sky' });

  // grid overlay with the exact same canvas as the room
  const g = new Cv(cv.w, cv.h);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const c = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
    for (let e = 0; e < 4; e++) { const p = c[e], q = c[(e + 1) % 4]; g.line(p[0], p[1], q[0], q[1], '#FFF8E8'); }
  }
  save('grid_overlay_8x8', g, { kind: 'overlay', label: '配置中のマス目（room_8x8と同じ大きさ・同じ位置に重ねる）', group: '部屋・床' });
}

// ---------- tiles ----------
const tile = (name, label, fc, oc) => { const k = iso(1, 1, 0); k.cv.lay(t => t.poly([k.P(0, 0), k.P(1, 0), k.P(1, 1), k.P(0, 1)], fc), oc); save(name, k.cv, { kind: 'floor', foot: [1, 1], H: 0, label, group: '部屋・床' }); };
tile('floor_tile_a_1x1', '床タイル（明）', (x, y) => y % 4 === 1 ? '#B98A5C' : '#E6BE8C', OL);
tile('floor_tile_b_1x1', '床タイル（暗）', (x, y) => y % 4 === 1 ? '#B98A5C' : '#DDB07C', OL);
tile('tile_ok_1x1', '置けるマス（緑・網かけ）', (x, y) => (x + y) % 2 ? '#6FD39A' : '#B8EDCB', '#2E9A5C');
tile('tile_ng_1x1', '置けないマス（赤・網かけ）', (x, y) => (x + y) % 2 ? '#F07C7C' : '#F8C0C0', '#C83E3E');
{ const k = iso(2, 1, 0); k.cv.lay(t => t.poly([k.P(0, 0), k.P(2, 0), k.P(2, 1), k.P(0, 1)], (x, y) => (x + y) % 2 ? '#FFF1A6' : null), null); save('sunlight_2x1', k.cv, { kind: 'floor', foot: [2, 1], H: 0, label: '日なた（網かけで半透明）', group: '部屋・床' }); }

// ---------- furniture ----------
const F = (name, w, d, H, label, draw, names, group = '家具') => { const k = iso(w, d, H); draw(k); save(name, k.cv, { kind: group === '壁かけ' ? 'wall' : 'furniture', foot: [w, d], H, label, group }, names); };
const rope = (x, y) => y % 3 === 0 ? '#C29E66' : ROPE;
F('cat_bed_1x1', 1, 1, 12, '猫ベッド', k => { k.cyl(.5, .5, 0, .42, 6, PINK); k.elli(.5, .5, 6, .29, CREAM); k.elli(.5, .5, 6.5, .15, '#FFFFFF', null); });
F('cat_tower_1x1', 1, 1, 66, 'キャットタワー（中段28・上段59ドットに乗れる）', k => {
  k.box(.05, .05, 0, .9, .9, 5, LW); k.cyl(.5, .5, 5, .1, 23, ROPE, rope); k.box(.12, .12, 28, .76, .76, 4, LW);
  k.cyl(.5, .5, 32, .1, 23, ROPE, rope); k.box(.08, .08, 55, .84, .84, 4, LW); k.elli(.5, .5, 59, .3, PINK); k.elli(.5, .5, 59.5, .17, CREAM, null);
  const h = k.P(.82, .88, 28); k.cv.lay(t => t.line(h[0], h[1], h[0], h[1] + 8, DW), null); k.cv.lay(t => t.ell(h[0] + .5, h[1] + 10.5, 2.6, 2.6, YEL));
});
F('scratcher_1x1', 1, 1, 46, '爪とぎ', k => {
  k.box(.15, .15, 0, .7, .7, 4, LW); k.cyl(.5, .5, 4, .14, 31, ROPE, (x, y) => y % 3 === 0 ? '#C29E66' : '#D2B07A'); k.cyl(.5, .5, 35, .2, 3, LW);
  const b = k.P(.5, .5, 42); k.cv.lay(t => { t.ell(b[0], b[1], 3.6, 3.6, PINK); t.set(b[0] - 1.5, b[1] - 1.5, '#FFFFFF'); });
});
F('cardboard_box_1x1', 1, 1, 21, 'ダンボール箱', k => {
  const C = '#D6A465', { P } = k;
  k.cv.lay(t => t.poly([P(.1, .1, 12), P(.9, .1, 12), P(.9, -.05, 20), P(.1, -.05, 20)], sh(C, .95)));
  k.cv.lay(t => t.poly([P(.1, .1, 12), P(.1, .9, 12), P(-.05, .9, 20), P(-.05, .1, 20)], sh(C, .84)));
  k.box(.1, .1, 0, .8, .8, 12, C, { t: '#6E4E30', nohl: true });
  k.cv.lay(t => t.poly([P(.1, .9, 12), P(.9, .9, 12), P(.9, 1.06, 8), P(.1, 1.06, 8)], sh(C, 1.05)));
  k.cv.lay(t => t.poly([P(.9, .1, 12), P(.9, .9, 12), P(1.06, .9, 8), P(1.06, .1, 8)], sh(C, .96)));
  const a = P(.5, .9, 1), b = P(.5, .9, 8); k.cv.lay(t => t.line(a[0], a[1], b[0], b[1], '#B9874E'), null);
});
const foodBowl = full => k => {
  k.cyl(.5, .5, 0, .25, 4, ROSE);
  if (!full) k.cv.lay(t => { const [x, y] = k.P(.5, .5, 4); t.ell(x, y, 4, 2, sh(ROSE, .72)); t.ell(x - 1, y - .6, 1.6, .7, sh(ROSE, .85)); }, null);
  if (full) k.cv.lay(t => { const [x, y] = k.P(.5, .5, 4); t.ell(x, y, 4, 2, '#A8714A'); [[-2, -1], [1, -1], [0, 0], [2, 0], [-1, 0]].forEach(([dx, dy]) => t.set(x + dx, y + dy, '#7A4A2C')); }, null);
};
F('food_bowl_1x1', 1, 1, 8, 'ごはん皿（中身あり）', foodBowl(true), { '#A8714A': 'kibble', '#7A4A2C': 'kibble' });
F('water_bowl_1x1', 1, 1, 8, '水入れ', k => { k.cyl(.5, .5, 0, .25, 4, SKY); k.cv.lay(t => { const [x, y] = k.P(.5, .5, 4); t.ell(x, y, 4, 2, '#CDEBFA'); t.set(x - 2, y - 1, '#FFFFFF'); }, null); });
F('litter_box_1x1', 1, 1, 10, '猫トイレ', k => { k.box(.08, .15, 0, .84, .7, 7, LAV, { nohl: true }); k.cv.lay(t => t.poly([k.P(.16, .23, 7), k.P(.84, .23, 7), k.P(.84, .77, 7), k.P(.16, .77, 7)], (x, y) => (x * 3 + y) % 5 === 0 ? '#DCCDA8' : '#EFE3C2'), null); });
F('yarn_ball_1x1', 1, 1, 10, '毛糸玉', k => {
  const [x, y] = k.P(.5, .5, 5);
  k.cv.lay(t => { t.ell(x, y, 4.6, 4.6, PINK); t.line(x - 3, y - 1, x + 2, y - 3, '#D9807A'); t.line(x - 3, y + 2, x + 3, y, '#D9807A'); });
  k.cv.lay(t => t.line(x + 3, y + 4, x + 9, y + 5, '#D9807A'), null);
});
F('sofa_2x1', 2, 1, 29, 'ソファ（座面12・背もたれ26ドット）', k => {
  k.box(0, .05, 0, 2, .28, 26, SKY); k.box(0, .05, 0, .22, .9, 18, SKY); k.box(.22, .33, 0, 1.56, .62, 12, SKY);
  k.cv.lay(t => { const a = k.P(1, .35, 12), b = k.P(1, .93, 12); t.line(a[0], a[1], b[0], b[1], sh(SKY, .8)); }, null);
  k.box(.42, .36, 12, .3, .12, 9, PINK); k.box(1.78, .05, 0, .22, .9, 18, SKY);
});
F('bed_2x1', 2, 1, 31, 'ベッド', k => {
  k.box(0, .05, 0, .12, .9, 29, WOOD); k.box(.12, .05, 0, 1.76, .9, 8, WOOD); k.box(.14, .08, 8, 1.72, .84, 6, CREAM);
  k.box(.22, .2, 14, .36, .6, 4, '#FFFFFF'); k.box(.75, .06, 12, 1.13, .88, 3, PINK);
  k.cv.lay(t => { for (let i = 0; i < 3; i++) { const a = k.P(1.0 + i * .3, .1, 15), b = k.P(1.0 + i * .3, .9, 15); t.line(a[0], a[1], b[0], b[1], '#E58F88'); } }, null);
  k.box(1.88, .05, 0, .12, .9, 13, WOOD);
});
const desk = mug => k => {
  [[.06, .08], [1.84, .08], [.06, .82], [1.84, .82]].forEach(([a, b]) => k.box(a, b, 0, .1, .1, 28, DW, { nohl: true }));
  k.box(0, 0, 28, 2, 1, 3, LW); k.box(.3, .25, 31, .45, .32, 3, MINT); if (mug) k.cyl(1.55, .45, 31, .09, 5, '#FFFFFF', '#E4DCD0');
};
F('desk_2x1', 2, 1, 38, '机（マグカップあり）', desk(true), { '#E4DCD0': 'mug' });
F('chair_1x1', 1, 1, 32, '椅子', k => {
  [[.2, .2], [.73, .2], [.2, .73]].forEach(([a, b]) => k.box(a, b, 0, .07, .07, 14, DW, { nohl: true }));
  k.box(.2, .2, 14, .6, .6, 3, WOOD);
  k.cv.lay(t => t.poly([k.P(.27, .3, 17), k.P(.74, .3, 17), k.P(.74, .74, 17), k.P(.27, .74, 17)], PINK), null);
  k.box(.73, .73, 0, .07, .07, 14, DW, { nohl: true }); k.box(.2, .2, 17, .6, .08, 15, WOOD);
});
F('bookshelf_2x1', 2, 1, 64, '本棚（右奥の壁ぎわ）', k => {
  k.box(0, 0, 0, 2, .45, 62, WOOD);
  const cols = [ROSE, SKY, MINT, YEL, LAV, PINK, CREAM];
  [[4, 22], [24, 42], [44, 59]].forEach(([z0, z1], ri) => k.cv.lay(t => {
    t.poly(k.pb(.45, .1, 1.9, z0, z1), '#6E4A2E');
    let a = .14, i = ri * 3; const lim = ri === 1 ? 1.1 : 1.86;
    for (;;) {
      const wd = [.11, .09, .13, .1, .12][i % 5], h = [13, 15, 11, 14, 12][(i + ri) % 5]; if (a + wd > lim) break;
      const top = z0 + Math.min(h, z1 - z0 - 2);
      t.poly(k.pb(.45, a, a + wd, z0, top), cols[i % 7]); t.poly(k.pb(.45, a, a + wd, top - 2, top - 1), sh(cols[i % 7], .8));
      a += wd + .015; i++;
    }
  }, null));
  const [x, y] = k.P(1.5, .45, 24); k.cv.lay(t => t.ell(x, y - 3.5, 3.4, 3.4, PINK));
});
F('plant_1x1', 1, 1, 41, '観葉植物', k => {
  k.cyl(.5, .5, 0, .2, 11, '#E39A72'); k.elli(.5, .5, 11, .15, '#6E4A2E', null);
  const [x, y] = k.P(.5, .5, 11);
  k.cv.lay(t => [-55, -28, 0, 28, 55, -12, 14].forEach((g, i) => { const r = g * Math.PI / 180; t.ell(x + Math.sin(r) * 9, y - 1 - Math.cos(r) * 9, 2.6, i > 4 ? 7 : 9, i % 2 ? '#7CC48C' : '#5DAE72', r); }));
});
const lamp = on => k => {
  const [bx, by] = k.P(.5, .5, 0);
  if (on) k.cv.lay(t => t.ell(bx, by - 52, 15, 15, (x, y) => (x + y) % 2 ? '#FFEFB0' : null), null);
  k.elli(.5, .5, 0, .15, '#6E5A4C'); k.cv.lay(t => t.rect(bx - .5, by - 46, 2, 46, '#6E5A4C'));
  k.cv.lay(t => t.poly([[bx - 5, by - 59], [bx + 6, by - 59], [bx + 9, by - 46], [bx - 8, by - 46]], (x, y) => y % 3 === 0 ? (on ? '#F6DC9A' : '#D9CBB0') : (on ? '#FFF0C4' : '#ECE2CF')));
};
F('floor_lamp_1x1', 1, 1, 65, 'ランプ（明かりがついている）', lamp(true), { '#FFEFB0': 'glow' });
F('rug_2x2', 2, 2, 1, 'ラグ（上に家具を重ねられる）', k => {
  k.cv.lay(t => t.poly([k.P(.1, .1), k.P(1.9, .1), k.P(1.9, 1.9), k.P(.1, 1.9)], (x, y) => {
    const u = (x + .5 - k.ox) / 16, v = (y + .5 - k.oy) / 8, a = (u + v) / 2, b = (v - u) / 2;
    const e = Math.min(a - .1, 1.9 - a, b - .1, 1.9 - b); if (e < .12) return '#9C84CC'; if (e < .2) return CREAM;
    const dm = Math.abs(a - 1) + Math.abs(b - 1); if (dm < .35) return PINK; if (dm < .45) return CREAM;
    return (x + y) % 4 === 0 ? '#C7B4E8' : LAV;
  }));
});
F('catwalk_shelf_wall', 1, .4, 13, 'キャットウォーク（壁・高さ約45ドット）', k => {
  k.cv.lay(t => { t.poly([k.P(.25, 0, 2), k.P(.25, .32, 7), k.P(.25, 0, 7)], DW); t.poly([k.P(.75, 0, 2), k.P(.75, .32, 7), k.P(.75, 0, 7)], DW); });
  k.box(0, 0, 7, 1, .4, 3, WOOD);
}, null, '壁かけ');
F('clock_wall', 1, 0, 26, '猫耳の時計（壁）', k => {
  const ring = (ra, rz) => { const p = []; for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; p.push(k.P(.5 + ra * Math.cos(t), 0, 12 + rz * Math.sin(t))); } return p; };
  k.cv.lay(t => {
    t.poly([k.P(.18, 0, 16), k.P(.3, 0, 24), k.P(.42, 0, 18)], '#5B4636'); t.poly([k.P(.58, 0, 18), k.P(.7, 0, 24), k.P(.82, 0, 16)], '#5B4636');
    t.poly(ring(.46, 9), '#5B4636'); t.poly(ring(.36, 7), CREAM);
    const c = k.P(.5, 0, 12), u = k.P(.5, 0, 17), r = k.P(.66, 0, 12); t.line(c[0], c[1], u[0], u[1], '#5B4636'); t.line(c[0], c[1], r[0], r[1], '#5B4636');
  });
}, null, '壁かけ');
F('picture_wall', 1.2, 0, 29, '魚の絵（壁）', k => {
  k.cv.lay(t => {
    t.poly(k.pb(0, .05, 1.15, 6, 28), WOOD); t.poly(k.pb(0, .14, 1.06, 9, 25), '#D6EEF8');
    t.poly([k.P(.35, 0, 17), k.P(.6, 0, 21), k.P(.8, 0, 17), k.P(.6, 0, 13)], SKY); t.poly([k.P(.8, 0, 17), k.P(.95, 0, 21), k.P(.95, 0, 13)], SKY);
    const e = k.P(.45, 0, 18); t.set(e[0], e[1], OL);
  });
}, null, '壁かけ');

// ---------- furniture states (separate images so PNG users can switch them) ----------
const ST = (name, base, w, d, H, label, draw) => { const k = iso(w, d, H); draw(k); save(name, k.cv, { kind: 'state', state_of: base, foot: [w, d], H, label, group: '家具の状態' }); };
ST('food_bowl_1x1_empty', 'food_bowl_1x1', 1, 1, 8, 'ごはん皿（からっぽ）', foodBowl(false));
ST('desk_2x1_nomug', 'desk_2x1', 2, 1, 38, '机（マグカップを落としたあと）', desk(false));
ST('floor_lamp_1x1_off', 'floor_lamp_1x1', 1, 1, 65, 'ランプ（明かりが消えている）', lamp(false));

// ---------- what each piece of furniture is for (read by the space; characters only rank these) ----------
// use: activity -> who can do it there ('any' | 'creature' | 'humanoid')
// spot: where the resident stands to use it ('front' = a free tile next to it, 'on' = on top at seat height, 'in' = inside)
// seat: height (dots) of the surface the resident sits or lies on; perch: heights a climber can jump up to
// states: images to swap in, and when
const FUNC = {
  cat_bed_1x1: { use: { sleep: 'creature', relax: 'creature' }, spot: 'on', seat: 6 },
  cat_tower_1x1: { use: { play: 'creature' }, spot: 'on', perch: [28, 59] },
  scratcher_1x1: { use: { play: 'creature' }, spot: 'front' },
  cardboard_box_1x1: { use: { hide: 'creature', sleep: 'creature' }, spot: 'in', seat: 3 },
  food_bowl_1x1: { use: { eat: 'creature' }, spot: 'front', states: { empty: { image: 'food_bowl_1x1_empty', when: '食べ終わったあと。「ごはん」コマンドで元にもどる' } } },
  water_bowl_1x1: { use: { drink: 'creature' }, spot: 'front' },
  litter_box_1x1: { use: { toilet: 'creature' }, spot: 'in', seat: 7 },
  yarn_ball_1x1: { use: { play: 'any' }, spot: 'front' },
  sofa_2x1: { use: { sleep: 'any', relax: 'any' }, spot: 'on', seat: 12, perch: [26] },
  bed_2x1: { use: { sleep: 'any', relax: 'humanoid' }, spot: 'on', seat: 14 },
  desk_2x1: { use: { eat: 'humanoid', play: 'humanoid' }, spot: 'front', needs_nearby: 'chair_1x1', perch: [31], states: { nomug: { image: 'desk_2x1_nomug', when: '`mischief` の住人がマグカップを落としたあと。次の朝（5:00）に元にもどる' } } },
  chair_1x1: { use: { relax: 'humanoid' }, spot: 'on', seat: 17, perch: [17] },
  bookshelf_2x1: { use: { play: 'humanoid' }, spot: 'front', perch: [62] },
  plant_1x1: { use: {} },
  floor_lamp_1x1: { use: {}, states: { off: { image: 'floor_lamp_1x1_off', when: 'あさ・ひる・ゆうがた。よるだけ明かりをつける' } } },
  rug_2x2: { use: { relax: 'any' }, spot: 'on', seat: 1, under: true },
  sunlight_2x1: { use: { relax: 'any' }, spot: 'on', seat: 0, moves: true },
  catwalk_shelf_wall: { use: {}, perch: [13] },
  clock_wall: { use: {} },
  picture_wall: { use: {} },
};
for (const [n, f] of Object.entries(FUNC)) { if (!manifest[n]) throw new Error('FUNC: unknown ' + n); Object.assign(manifest[n], f); }

// ---------- Pallas's cat (マヌルネコ) ----------
// Canvas 34x26 dots, facing right. Ground contact point = (17, 24).
const COATS = {
  normal: { G: '#A89B8D', g: '#8F8273', L: '#DCD2C4', D: '#5B4D44', label: 'ふつう' },
  winter: { G: '#C4B8A8', g: '#A99D8D', L: '#EEE6DA', D: '#6D5F55', label: '冬毛' },
  summer: { G: '#A88F74', g: '#8E765E', L: '#D9C6AC', D: '#5A4636', label: '夏毛' },
};
const W = '#F6F1EA', Y = '#EAD54A', PU = '#2A201B', N = '#C98A86', B = '#2E2622';
function cat(pose, c) {
  const cv = new Cv(34, 26);
  const fluff = base => (x, y) => ((x * 3 + y * 2) % 9 === 0 ? c.g : base);
  const tail = pts => cv.lay(t => pts.forEach((p, i) => t.ell(p[0], p[1], p[2] || 2.5, p[2] || 2.5, i === pts.length - 1 ? B : (i % 2 ? c.D : c.G))));
  const legs = (xs, col) => cv.lay(t => xs.forEach(x => { t.rect(x, 17, 3, 7, col); t.rect(x, 23, 3, 1, c.L); }));
  const head = (hx, hy, eyes) => {
    cv.lay(t => { t.ell(hx - 5.5, hy - 3.6, 2.3, 1.9, c.G); t.ell(hx + 5.5, hy - 3.9, 2.3, 1.9, c.G); t.set(hx - 5.5, hy - 4, c.D); t.set(hx + 5.5, hy - 4.3, c.D); });
    cv.lay(t => {
      t.ell(hx, hy, 7.2, 5.4, (x, y) => (y < hy - 2 && (x * 3 + y * 2) % 7 === 0) ? c.g : c.G);
      [[-1, -4], [1, -4], [3, -4], [0, -3], [2, -3]].forEach(([dx, dy]) => t.set(hx + dx, hy + dy, c.D));
      [[-1, -2], [0, -2], [3, -2], [4, -2]].forEach(([dx, dy]) => t.set(hx + dx, hy + dy, W));
      if (eyes === 'open') { [[-1, -1], [0, -1], [-1, 0], [3, -1], [4, -1], [3, 0]].forEach(([dx, dy]) => t.set(hx + dx, hy + dy, Y)); t.set(hx, hy, PU); t.set(hx + 4, hy, PU); }
      else if (eyes === 'happy') [[-1, 0], [0, -1], [3, -1], [4, 0]].forEach(([dx, dy]) => t.set(hx + dx, hy + dy, c.D));
      else [[-1, 0], [0, 0], [3, 0], [4, 0]].forEach(([dx, dy]) => t.set(hx + dx, hy + dy, c.D));
      t.ell(hx + 1.5, hy + 2.4, 2.8, 1.5, W);
      t.set(hx + 1, hy + 1, N); t.set(hx + 2, hy + 1, N); t.set(hx + 1, hy + 2, c.D);
      [[-2, 1], [-3, 1], [-4, 2], [-2, 3], [-3, 3], [-4, 3]].forEach(([dx, dy]) => t.set(hx + dx, hy + dy, c.D));
    });
  };
  const body = (x, y, rx, ry, rot = 0, belly) => cv.lay(t => { t.ell(x, y, rx, ry, fluff(c.G), rot); if (belly) t.ell(belly[0], belly[1], belly[2], belly[3], c.L); });
  switch (pose) {
    case 'sit':
    case 'groom':
      tail([[10, 22], [8, 22], [6, 21], [5, 19], [5, 17], [6, 15]]);
      body(15, 17, 7, 6.5, 0, [17, 19, 3.2, 4.5]);
      cv.lay(t => { t.rect(13, 19, 3, 5, c.G); t.rect(17, 19, 3, 5, c.G); t.rect(13, 23, 3, 1, c.L); t.rect(17, 23, 3, 1, c.L); });
      if (pose === 'sit') head(18, 9, 'open');
      else { head(17, 9, 'closed'); cv.lay(t => { t.line(19, 16, 21, 12, c.G, 3); t.ell(22.5, 11, 1.8, 2.4, c.L); }); }
      break;
    case 'loaf':
      body(16, 18.5, 10, 5.2);
      head(22, 13, 'happy');
      tail([[8, 21.5, 2.2], [11, 22, 2.2], [14, 22, 2.2], [17, 22, 2.2], [20, 21.5, 2.2]]);
      break;
    case 'sleep':
      body(15, 18.5, 11, 5.5);
      head(22, 18, 'closed');
      tail([[5, 21, 2.2], [8, 22, 2.2], [12, 22, 2.2], [16, 22, 2.2], [19, 21.5, 2.2]]);
      break;
    case 'walk_1':
    case 'walk_2': {
      const far = pose === 'walk_1' ? [7, 19] : [10, 21], near = pose === 'walk_1' ? [10, 22] : [7, 18];
      tail([[7, 14, 2.3], [5, 15.5, 2.3], [4, 17.5, 2.3], [3.6, 19.5, 2.3]]);
      legs(far, c.g);
      body(14, pose === 'walk_1' ? 14.5 : 14, 9, 5.3, 0, [15, 17.5, 6, 2]);
      legs(near, c.G);
      head(24, pose === 'walk_1' ? 10 : 9.5, 'open');
      break;
    }
    case 'stretch':
      tail([[6, 11, 2.3], [5, 9, 2.3], [5, 7, 2.3], [6, 5, 2.3], [7, 3.4, 2.3]]);
      cv.lay(t => { t.rect(5, 14, 3, 10, c.g); t.rect(5, 23, 3, 1, c.L); });
      body(14, 15.5, 9.5, 4.6, .28);
      cv.lay(t => { t.rect(8, 15, 3, 9, c.G); t.rect(8, 23, 3, 1, c.L); t.line(19, 18, 26, 21, c.G, 3); });
      head(25.5, 16, 'closed');
      break;
  }
  return cv;
}
const POSES = { sit: 'おすわり', loaf: '香箱座り', sleep: '丸まって寝る', walk_1: '歩く1', walk_2: '歩く2', stretch: '伸び', groom: '毛づくろい' };
for (const p of Object.keys(POSES)) save('cat_' + p, cat(p, COATS.normal), { kind: 'character', anchor: [17, 24], bubble_at: [14, 3], label: '見本キャラ（マヌルネコ）：' + POSES[p], group: '見本キャラ' });
for (const [k, c] of Object.entries(COATS)) save('cat_sit_' + k, cat('sit', c), { kind: 'character', anchor: [17, 24], bubble_at: [14, 3], label: '見本キャラの色ちがい：' + c.label, group: '見本キャラの色ちがい' });

// ---------- character slot guide ----------
// Any resident (the user's Muse avatar drawn as pixel art) must fit these rules.
const SIL = '#B8ADA2', SIL_L = '#D6CDC3';
function humanSilhouette() {
  const cv = new Cv(24, 46);
  cv.lay(t => { t.rect(7, 36, 4, 8, SIL); t.rect(13, 36, 4, 8, SIL); });
  cv.lay(t => { t.poly([[7, 21], [17, 21], [19, 37], [5, 37]], SIL); t.line(5, 23, 3, 33, SIL, 3); t.line(18, 23, 20, 33, SIL, 3); });
  cv.lay(t => { t.ell(12, 12.5, 8.4, 8.4, SIL); t.ell(12, 14, 6, 5, SIL_L); t.bitmap(['.###.', '#...#', '...#.', '..#..', '.....', '..#..'], 10, 10, '#FFFFFF'); });
  return cv;
}
save('char_silhouette_human', humanSilhouette(), { kind: 'guide', anchor: [12, 44], bubble_at: [10, 3], label: '人型キャラの大きさの目安（中身はアバターに合わせて描く）', group: 'キャラのきまり' });
{
  const cv = new Cv(124, 66), GY = 59, RED = '#E0453E', BLUE = '#4A7FD0', FAINT = '#D9C7A6';
  const tileAt = (cx, cy) => cv.lay(t => t.poly([[cx - 16, cy], [cx, cy - 8], [cx + 16, cy], [cx, cy + 8]], '#EAD9B8'), '#C9A57A');
  const C1 = 44, C2 = 96;
  // height lines: 28 = small creature, 44 = humanoid, 56 = absolute max
  [[28, FAINT], [44, FAINT], [56, '#E7A79B']].forEach(([hgt, col]) => { for (let x = 14; x < 122; x += 2) cv.set(x, GY - hgt, col); });
  for (let y = GY - 56; y <= GY; y++) cv.set(6, y, OL);
  for (let h = 0; h <= 56; h += 8) cv.rect(h % 16 === 0 ? 3 : 4, GY - h, h % 16 === 0 ? 4 : 3, 1, OL);
  tileAt(C1, GY); tileAt(C2, GY);
  const put = (spr, ax, ay, cx, bub) => {
    const ox = cx - ax, oy = GY - ay;
    for (let y = 0; y < spr.h; y++) for (let x = 0; x < spr.w; x++) { const c = spr.p[y * spr.w + x]; if (c) cv.set(ox + x, oy + y, c); }
    cv.set(cx, GY, RED); cv.set(cx - 1, GY, RED); cv.set(cx + 1, GY, RED); cv.set(cx, GY - 1, RED); cv.set(cx, GY + 1, RED);
    const bx = ox + bub[0], by = oy + bub[1];
    cv.rect(bx - 1, by - 1, 3, 3, BLUE);
  };
  put(cat('sit', COATS.normal), 17, 24, C1, [14, 3]);
  put(humanSilhouette(), 12, 44, C2, [10, 3]);
  save('character_guide', cv, { kind: 'guide', label: 'キャラの決まり：赤＝足元（anchor）・青＝吹き出しの位置（bubble_at）・点線＝高さ28/44/56ドット', group: 'キャラのきまり' });
}

// ---------- speech bubbles ----------
function bubble(draw) {
  const cv = new Cv(24, 20);
  cv.lay(t => {
    t.area(1, 1, 22, 13, (x, y) => { const cx = Math.max(4, Math.min(19, x)), cy = Math.max(4, Math.min(10, y)); return (x - cx) ** 2 + (y - cy) ** 2 <= 9.5 && x > 1 && x < 22 && y > 1 && y < 14; }, '#FFFFFF');
    t.poly([[5, 12], [10, 12], [4, 18]], '#FFFFFF');
  });
  draw(cv); return cv;
}
const BUB = {
  bubble_nya: ['鳴く（ニャ）', cv => { cv.bitmap(['.###.', '.....', '.....', '.....', '#####'], 5, 4, INK); cv.bitmap(['.#...', '#####', '.#..#', '..#..', '..#..'], 12, 4, INK); }],
  bubble_zzz: ['寝ている', cv => { cv.bitmap(['#####', '...#.', '..#..', '.#...', '#####'], 6, 3, '#6A7FC4'); cv.bitmap(['####', '..#.', '.#..', '####'], 13, 6, '#6A7FC4'); }],
  bubble_dots: ['ひま・考え中', cv => { [6, 10, 14].forEach(x => cv.rect(x, 7, 2, 2, INK)); }],
  bubble_heart: ['うれしい', cv => cv.bitmap(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], 8, 4, '#E8726A')],
  bubble_note: ['ごきげん', cv => cv.bitmap(['...##.', '...#.#', '...#..', '.###..', '####..', '.##...'], 9, 3, INK)],
  bubble_angry: ['なですぎ', cv => cv.bitmap(['.#.#.', '##.##', '.....', '##.##', '.#.#.'], 9, 4, '#E0453E')],
  bubble_fish: ['おなかすいた', cv => cv.lay(t => { t.ell(10, 7.5, 3.6, 2.2, SKY); t.poly([[13, 7.5], [16.5, 5], [16.5, 10]], SKY); t.set(8, 7, OL); })],
};
for (const [n, [l, d]] of Object.entries(BUB)) save(n, bubble(d), { kind: 'bubble', label: '吹き出し：' + l, group: '吹き出し' });

// ---------- icons (14x14 dots -> 28px) ----------
const ICONS = {
  icon_food: ['ごはん', cv => { cv.lay(t => { t.ell(7, 7, 4.2, 1.6, '#A8714A'); t.set(5, 6, '#7A4A2C'); t.set(8, 6, '#7A4A2C'); }); cv.lay(t => { t.area(1, 7, 13, 12, (x, y) => (x - 7) ** 2 / 30 + (y - 7.5) ** 2 / 16 <= 1 && y >= 7.5, ROSE); t.set(4, 9, '#F6B8B0'); }); }],
  icon_treat: ['おやつ', cv => cv.lay(t => { t.ell(6, 7, 4.2, 2.6, SKY); t.poly([[9.5, 7], [12.8, 4.3], [12.8, 9.7]], SKY); t.set(4, 6, OL); })],
  icon_toy: ['猫じゃらし', cv => { cv.lay(t => t.line(3, 12, 8, 6, DW)); cv.lay(t => { t.ell(9.6, 4, 1.5, 2.6, '#F08F76', .6); t.ell(11, 6, 1.3, 2.2, YEL, 1.2); }); }],
  icon_edit: ['模様替え', cv => { cv.lay(t => t.rect(2, 4, 10, 4, SKY)); cv.lay(t => { t.rect(1, 7, 2, 5, SKY); t.rect(11, 7, 2, 5, SKY); }); cv.lay(t => t.rect(3, 8, 8, 3, '#A8CCEB')); }],
  icon_rotate: ['回転', cv => { cv.area(1, 1, 13, 13, (x, y) => { const d = Math.hypot(x - 7, y - 7); return d >= 3 && d <= 5 && !(x > 7 && y < 7); }, INK); cv.poly([[7, .5], [10.5, 3], [7, 5.5]], INK); }],
  icon_trash: ['削除', cv => { cv.rect(2, 2, 10, 2, INK).rect(5, 1, 4, 1, INK).rect(3, 4, 8, 1, INK).rect(3, 4, 1, 9, INK).rect(10, 4, 1, 9, INK).rect(3, 12, 8, 1, INK).rect(5, 6, 1, 4, INK).rect(8, 6, 1, 4, INK); }],
  icon_check: ['決定', cv => { cv.line(2, 6, 5, 9, '#2E9A5C', 2); cv.line(5, 9, 11, 3, '#2E9A5C', 2); }],
  icon_close: ['閉じる', cv => { cv.line(3, 3, 10, 10, INK, 2); cv.line(10, 3, 3, 10, INK, 2); }],
  icon_back: ['戻る', cv => { cv.line(9, 2, 4, 7, INK, 2); cv.line(4, 7, 9, 12, INK, 2); }],
  icon_heart: ['なでる', cv => cv.lay(t => { t.bitmap(['.###...###.', '#####.#####', '###########', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....'], 1, 2, '#E8726A'); t.set(3, 3, '#FFFFFF'); t.set(2, 4, '#FFFFFF'); })],
  icon_moon: ['眠気・夜', cv => cv.lay(t => t.area(1, 1, 13, 13, (x, y) => (x - 7) ** 2 + (y - 7) ** 2 <= 25 && (x - 9.6) ** 2 + (y - 5) ** 2 > 16, YEL))],
  icon_sun: ['昼', cv => { [[7, 0, 7, 1], [7, 12, 7, 13], [0, 7, 1, 7], [12, 7, 13, 7], [2, 2, 3, 3], [11, 2, 10, 3], [2, 11, 3, 10], [11, 11, 10, 10]].forEach(([a, b, c, d]) => cv.line(a, b, c, d, '#E89A3C')); cv.lay(t => t.ell(7, 7, 3.4, 3.4, YEL)); }],
  icon_yarn: ['遊びたい', cv => cv.lay(t => { t.ell(7, 7, 4.6, 4.6, PINK); t.line(4, 6, 9, 3, '#D9807A'); t.line(3, 9, 10, 6, '#D9807A'); t.line(6, 11, 11, 8, '#D9807A'); })],
  icon_paw: ['マヌルネコ', cv => { cv.ell(7, 9.5, 3, 2.4, INK).ell(3.5, 5.8, 1.3, 1.5, INK).ell(5.8, 3.8, 1.3, 1.5, INK).ell(8.2, 3.8, 1.3, 1.5, INK).ell(10.5, 5.8, 1.3, 1.5, INK); }],
};
for (const [n, [l, d]] of Object.entries(ICONS)) { const cv = new Cv(14, 14); d(cv); save(n, cv, { kind: 'icon', label: 'アイコン：' + l, group: 'アイコン' }); }

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log('assets:', Object.keys(manifest).length);
