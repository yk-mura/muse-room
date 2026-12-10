// Muse Room：オーダー家具の 設計図（レシピ）を ドット絵に する 道具。tools/pixel.js（公式の 素材を 描いた もの）と おなじ 描きかたを ブラウザで うごく ように した もの。
// MUSE.md「1-8. オーダー家具」の きまりの とおり。window.MusePixel に 入る。
{
const OL = '#3A2820';
const hx = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const sh = (h, f) => '#' + hx(h).map(v => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('').toUpperCase();

class Cv {
  constructor(w, h) { this.w = Math.ceil(w); this.h = Math.ceil(h); this.p = new Array(this.w * this.h).fill(null); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (!c || x < 0 || y < 0 || x >= this.w || y >= this.h) return this; this.p[y * this.w + x] = c; return this; }
  area(x0, y0, x1, y1, test, fc) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(this.w - 1, Math.ceil(x1)); y1 = Math.min(this.h - 1, Math.ceil(y1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (test(x + .5, y + .5)) {
      const c = typeof fc === 'function' ? fc(x, y) : fc; if (c) this.p[y * this.w + x] = c;
    }
    return this;
  }
  poly(pts, fc) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return this.area(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
      let ins = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
      }
      return ins;
    }, fc);
  }
  ell(cx, cy, rx, ry, fc) { const R = Math.max(rx, ry); return this.area(cx - R, cy - R, cx + R, cy + R, (x, y) => (x - cx) ** 2 / (rx * rx) + (y - cy) ** 2 / (ry * ry) <= 1, fc); }
  rect(x, y, w, h, fc) { return this.area(x, y, x + w - 1, y + h - 1, (px, py) => px >= x && px < x + w && py >= y && py < y + h, fc); }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (let n = 0; n < 2000; n++) {
      this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return this;
  }
  outline(c = OL) {
    const q = this.p.slice(), w = this.w, h = this.h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (q[y * w + x]) continue;
      if ((x + 1 < w && q[y * w + x + 1]) || (x > 0 && q[y * w + x - 1]) || (y + 1 < h && q[(y + 1) * w + x]) || (y > 0 && q[(y - 1) * w + x])) this.p[y * w + x] = c;
    }
    return this;
  }
  over(o) { for (let i = 0; i < this.p.length; i++) if (o.p[i]) this.p[i] = o.p[i]; return this; }
  lay(fn, oc = OL) { const t = new Cv(this.w, this.h); fn(t); if (oc) t.outline(oc); return this.over(t); }
  // s 倍の canvas に する（公式の PNG と おなじ 2倍）
  canvas(s = 2) {
    const c = document.createElement('canvas'); c.width = this.w * s; c.height = this.h * s; const x = c.getContext('2d');
    for (let i = 0; i < this.p.length; i++) if (this.p[i]) { x.fillStyle = this.p[i]; x.fillRect((i % this.w) * s, Math.floor(i / this.w) * s, s, s); }
    return c;
  }
}
// 1マス＝32×16 ドット。足もとの いちばん奥の かどが (d*16+1, H+1)
function iso(w, d, H) {
  const ox = d * 16 + 1, oy = H + 1, cv = new Cv((w + d) * 16 + 2, H + (w + d) * 8 + 2);
  return { cv, ox, oy, P: (a, b, z = 0) => [ox + (a - b) * 16, oy + (a + b) * 8 - z] };
}

// ---------- レシピ ----------
const NAMED = { wood: '#C98E58', lightwood: '#E3B57E', darkwood: '#8E5E3A', cream: '#FFF2D6', white: '#FFFFFF', ink: '#4A3326', leaf: '#5DAE72', gray: '#A8A39C', dark: '#5B4D44' };
const SLOTS = ['main', 'sub', 'accent'];
const USES = ['sleep', 'relax', 'play', 'hide'], WHO = ['any', 'creature', 'humanoid'], SPOTS = ['on', 'in', 'front'];
const SHAPES = { box: 6, cyl: 5, disc: 4, dome: 5, ell: 5, panel: 6, poly: 0, dot: 5, line: 0, ring: 0 };
const ZU = Math.hypot(16, 8); // 立てた まるの たての はんけい：1マスの へりの ながさ（約 17.9 ドット）
const num = v => typeof v === 'number' && Number.isFinite(v);
const dist = (p, q) => { const a = hx(p), b = hx(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };

// たしかめる：まちがいが あれば { ok:false, reason }（ひとつめの まちがい）。よければ { ok:true, recipe }（つかわない キーを おとした もの）
function check(r, opt = {}) {
  const no = reason => ({ ok: false, reason });
  if (!r || typeof r !== 'object') return no('レシピが ないよ');
  if (typeof r.name !== 'string' || !/^my_[a-z0-9_]{1,24}$/.test(r.name)) return no('なまえは my_ で はじまる 小文字・数字・_ で つけてね');
  const label = typeof r.label === 'string' ? r.label.trim() : '';
  if (!label || [...label].length > 10) return no('なまえ（label）は 1〜10文字だよ');
  if (r.kind !== 'furniture' && r.kind !== 'wall') return no('kind は furniture か wall だよ');
  const wall = r.kind === 'wall', f = r.foot;
  if (!Array.isArray(f) || f.length !== 2 || !f.every(num)) return no('foot は [よこ, おく] だよ');
  const [w, d] = f;
  if (wall ? !(w >= .5 && w <= 3 && d >= 0 && d <= .5) : !(Number.isInteger(w) && Number.isInteger(d) && w >= 1 && w <= 2 && d >= 1 && d <= 2)) return no(wall ? 'かべかけの foot は よこ 0.5〜3・おく 0〜0.5 だよ' : 'かぐの foot は 1×1 から 2×2 までだよ');
  if (!Number.isInteger(r.H) || r.H < 4 || r.H > (wall ? 60 : 80)) return no(`たかさ H は 4〜${wall ? 60 : 80} だよ`);
  const out = { name: r.name, label, kind: r.kind, foot: [w, d], H: r.H };
  if (wall) {
    const m = r.mount || [30, Math.min(60, 80 - r.H)];
    if (!Array.isArray(m) || m.length !== 2 || !m.every(Number.isInteger) || m[0] < 0 || m[0] > m[1] || m[1] + r.H > 80) return no('mount は [ひくい, たかい] で、たかい＋H が 80 まで だよ');
    out.mount = m;
    if (r.use && Object.keys(r.use).length) return no('かべかけには use を つけられないよ');
  } else {
    const u = r.use || {};
    if (typeof u !== 'object' || Array.isArray(u)) return no('use の かきかたが ちがうよ');
    for (const [k, v] of Object.entries(u)) if (!USES.includes(k) || !WHO.includes(v)) return no(`use に つかえるのは ${USES.join('・')}（any・creature・humanoid）だけだよ`);
    out.use = { ...u };
    if (Object.keys(u).length) {
      const spot = r.spot || 'front'; if (!SPOTS.includes(spot)) return no('spot は on・in・front だよ'); out.spot = spot;
      if (spot !== 'front') { const seat = r.seat ?? 0; if (!num(seat) || seat < 0 || seat > r.H) return no('seat は 0〜H だよ'); out.seat = seat; }
    }
    if (r.perch !== undefined) { if (!Array.isArray(r.perch) || r.perch.length > 2 || !r.perch.every(z => Number.isInteger(z) && z >= 0 && z <= r.H)) return no('perch は 0〜H の 数 2こまで だよ'); if (r.perch.length) out.perch = r.perch.slice(); }
  }
  if (r.light !== undefined) { if (typeof r.light !== 'boolean') return no('light は true か false だよ'); if (r.light) out.light = true; }
  if (!Array.isArray(r.parts) || !r.parts.length || r.parts.length > 60) return no('parts は 1〜60こ だよ');
  const avoid = opt.avoid || [], A = [-.25, w + .25], B = [-.25, d + .25], Z = [-2, r.H + 2];
  const inA = a => num(a) && a >= A[0] && a <= A[1], inB = b => num(b) && b >= B[0] && b <= B[1], inZ = z => num(z) && z >= Z[0] && z <= Z[1];
  const pt = p => Array.isArray(p) && p.length === 3 && inA(p[0]) && inB(p[1]) && inZ(p[2]);
  out.parts = [];
  for (const [i, p] of r.parts.entries()) {
    const bad = why => no(`parts の ${i + 1}こめ：${why}`);
    if (!p || typeof p !== 'object') return bad('かきかたが ちがうよ');
    const ks = Object.keys(p).filter(k => SHAPES[k] !== undefined); if (ks.length !== 1) return bad('かたちは box・cyl・disc・dome・ell・panel・poly・dot・line・ring の どれか 1つ');
    const k = ks[0], v = p[k];
    if (!Array.isArray(v)) return bad('かずの ならびが ないよ');
    if (k === 'poly') { if (v.length < 3 || v.length > 16 || !v.every(pt)) return bad('poly は [a,b,z] を 3〜16こ（家具の はんいの 中）'); }
    else if (k === 'line') { if (v.length !== 2 || !v.every(pt)) return bad('line は [a,b,z] を 2こ（家具の はんいの 中）'); }
    else if (k === 'ring') { const [pl, a, b, z, rr, hole = 0, dep = 0] = v; if (v.length < 5 || v.length > 7 || !['a', 'b'].includes(pl) || ![a, b, z, rr, hole, dep].every(num) || rr <= 0 || rr > 1.5 || hole < 0 || hole > .95 || dep < 0 || dep > 1) return bad("ring は ['a' か 'b', a, b, z, はんけい(マス 0〜1.5), あな(0〜0.95), あつみ(マス 0〜1)]");
      const zr = rr * ZU, h = dep / 2; if (!(pl === 'a' ? inA(a - rr) && inA(a + rr) && inB(b - h) && inB(b + h) : inB(b - rr) && inB(b + rr) && inA(a - h) && inA(a + h)) || !inZ(z - zr) || !inZ(z + zr)) return bad('ring が 家具の はんいから はみでているよ'); }
    else if (k === 'panel') { const [pl, at, s0, s1, z0, z1] = v; if (v.length !== 6 || !['a', 'b'].includes(pl) || !(pl === 'a' ? inA(at) && inB(s0) && inB(s1) : inB(at) && inA(s0) && inA(s1)) || !inZ(z0) || !inZ(z1) || s1 <= s0 || z1 <= z0) return bad('panel は [\'a\' か \'b\', いち, から, まで, z から, z まで]'); }
    else {
      if (v.length !== SHAPES[k] || !v.every(num)) return bad(`${k} は かずが ${SHAPES[k]}こ だよ`);
      if (!inA(v[0]) || !inB(v[1]) || !inZ(v[2])) return bad('家具の はんいの そとに あるよ');
      if (k === 'box' && (v[3] <= 0 || v[4] <= 0 || v[5] < 0 || v[0] + v[3] > A[1] || v[1] + v[4] > B[1] || v[2] + v[5] > Z[1])) return bad('box が はみでているよ');
      if (k === 'cyl' && (v[3] <= 0 || v[3] > 1.5 || v[4] < 0 || v[2] + v[4] > Z[1])) return bad('cyl の おおきさが へんだよ');
      if (k === 'disc' && (v[3] <= 0 || v[3] > 1.5)) return bad('disc の おおきさが へんだよ');
      if (k === 'dome' && (v[3] <= 0 || v[3] > 1.5 || v[4] <= 0 || v[2] + v[4] > Z[1])) return bad('dome の おおきさが へんだよ');
      if (k === 'ell' && (v[3] <= 0 || v[4] <= 0 || v[3] > 40 || v[4] > 40)) return bad('ell の おおきさが へんだよ');
      if (k === 'dot' && (v[3] < 1 || v[4] < 1 || v[3] > 16 || v[4] > 16)) return bad('dot は 1〜16 ドットだよ');
    }
    const c = p.color;
    if (typeof c !== 'string' || !(SLOTS.includes(c) || NAMED[c] || /^#[0-9a-fA-F]{6}$/.test(c))) return bad('color は #RRGGBB か main・sub・accent か なまえの ついた いろ');
    if (c[0] === '#' && avoid.some(s => dist(c, s) < 12)) return bad('まどの そらの いろは つかえないよ');
    const q = { [k]: JSON.parse(JSON.stringify(v)), color: c[0] === '#' ? c.toUpperCase() : c };
    if (p.outline === false || k === 'line') q.outline = false;
    if (p.lit === true) q.lit = true;
    out.parts.push(q);
  }
  return { ok: true, recipe: out };
}

// 描く：slot(main|sub|accent) の 色は slotColor で きめる。off＝true なら lit の パーツを くらく（明かりが きえた すがた）
function draw(r, slotColor, off = false) {
  const [w, d] = r.foot, k = iso(w, d, r.H), { cv, P } = k;
  for (const p of r.parts) {
    let c = SLOTS.includes(p.color) ? slotColor(p.color) : NAMED[p.color] || p.color;
    if (off && p.lit) c = sh(c, .78);
    const oc = p.outline === false ? null : OL;
    if (p.box) { const [a, b, z, aw, bd, h] = p.box, a1 = a + aw, b1 = b + bd, z1 = z + h;
      cv.lay(t => {
        t.poly([P(a1, b, z), P(a1, b1, z), P(a1, b1, z1), P(a1, b, z1)], sh(c, .72));
        t.poly([P(a, b1, z), P(a1, b1, z), P(a1, b1, z1), P(a, b1, z1)], sh(c, .86));
        t.poly([P(a, b, z1), P(a1, b, z1), P(a1, b1, z1), P(a, b1, z1)], c);
        if (h >= 2) { const hl = sh(c, 1.12), p1 = P(a, b1, z1), p2 = P(a1, b1, z1), p3 = P(a1, b, z1); t.line(p1[0] + 1, p1[1] - 1, p2[0], p2[1] - 1, hl); t.line(p3[0] - 1, p3[1] - 1, p2[0], p2[1] - 1, hl); }
      }, oc); }
    if (p.cyl) { const [a, b, z, rr, h] = p.cyl, [x, y] = P(a, b, z), rx = rr * 22.6, ry = rr * 11.3;
      cv.lay(t => { t.ell(x, y, rx, ry, sh(c, .8)); t.rect(x - rx, y - h, 2 * rx, h, sh(c, .8)); t.ell(x, y - h, rx, ry, c); }, oc); }
    if (p.disc) { const [a, b, z, rr] = p.disc, [x, y] = P(a, b, z); cv.lay(t => t.ell(x, y, rr * 22.6, rr * 11.3, c), oc); }
    if (p.dome) { const [a, b, z, rr, h] = p.dome, [x, y] = P(a, b, z), rx = rr * 22.6, ry = rr * 11.3; // ゆかに ふせた おわん（かまくら・クッション）
      cv.lay(t => t.area(x - rx, y - h, x + rx, y + ry, (px, py) => { const dx = (px - x) / rx; return (py <= y && dx * dx + ((py - y) / h) ** 2 <= 1) || (py > y && dx * dx + ((py - y) / ry) ** 2 <= 1); }, (px, py) => py + .5 > y - h * .25 ? sh(c, .86) : (px + .5 < x - rx * .35 && py + .5 < y - h * .55) ? sh(c, 1.12) : c), oc); }
    if (p.ell) { const [a, b, z, rx, ry] = p.ell, [x, y] = P(a, b, z); cv.lay(t => t.ell(x, y, rx, ry, (px, py) => py + .5 > y + ry * .45 ? sh(c, .86) : (px + .5 < x - rx * .3 && py + .5 < y - ry * .3 && px + .5 > x - rx * .7) ? sh(c, 1.12) : c), oc); }
    // 立てた まる（車輪・時計・かがみ）：'a' は b が いちの 面（a の 向きに ならぶ）、'b' は a が いちの 面。たての はんけいは はんけい×17.9 ドット。hole は あなの 大きさ（わ）
    // 立てた まる（車輪・時計・かがみ）：'a' は b が いちの 面（a の 向きに ならぶ）、'b' は a が いちの 面。たての はんけいは はんけい×17.9 ドット。
    // hole は あな（わ に なる）、dep は あつみ（マス）：うしろから 手前へ 1ドットずつ ずらして よこの 面（くらい）を かさね、いちばん 手前に おもての 面を 描く
    if (p.ring) { const [pl, a, b, z, rr, hole = 0, dep = 0] = p.ring, zr = rr * ZU, { ox, oy } = k;
      const face = (bb, aa) => (px, py) => { const u = (px - ox) / 16; let s, zz; if (pl === 'a') { s = u + bb; zz = oy + (s + bb) * 8 - py; s -= aa; } else { s = aa - u; zz = oy + (aa + s) * 8 - py; s -= bb; } return { q: (s / rr) ** 2 + ((zz - z) / zr) ** 2, s, zz }; };
      const at = (t) => pl === 'a' ? [a, b + t] : [a + t, b]; // t：めんの 前後（手前が ＋）
      const [cx, cy] = P(a, b, z), ex = rr * 16 + dep * 16 + 2, ey = rr * 8 + zr + dep * 8 + 2, n = Math.max(0, Math.round(dep * 16));
      cv.lay(t => {
        for (let i = 0; i < n; i++) { const [aa, bb] = at(-dep / 2 + dep * i / n), f = face(bb, aa); t.area(cx - ex, cy - ey, cx + ex, cy + ey, (px, py) => { const { q } = f(px, py); return q <= 1 && q >= hole * hole; }, sh(c, .72)); }
        const [aa, bb] = at(dep / 2), f = face(bb, aa), hl = sh(c, 1.12);
        t.area(cx - ex, cy - ey, cx + ex, cy + ey, (px, py) => { const { q } = f(px, py); return q <= 1 && q >= hole * hole; }, (px, py) => { const { q, s, zz } = f(px + .5, py + .5); const rim = hole > 0 ? q > (1 + hole * hole) / 2 : q > .78; return zz < z - zr * .55 ? sh(c, .86) : (rim && zz > z + zr * .2 && (pl === 'a' ? s < 0 : s > 0)) ? hl : c; });
      }, oc); }
    if (p.panel) { const [pl, at, s0, s1, z0, z1] = p.panel;
      const q = pl === 'b' ? [P(s0, at, z0), P(s1, at, z0), P(s1, at, z1), P(s0, at, z1)] : [P(at, s0, z0), P(at, s1, z0), P(at, s1, z1), P(at, s0, z1)];
      cv.lay(t => t.poly(q, c), oc); }
    if (p.poly) cv.lay(t => t.poly(p.poly.map(q => P(...q)), c), oc);
    if (p.dot) { const [a, b, z, dw, dh] = p.dot, [x, y] = P(a, b, z); cv.lay(t => t.rect(Math.round(x - dw / 2), Math.round(y - dh / 2), dw, dh, c), oc); }
    if (p.line) { const [p0, p1] = p.line.map(q => P(...q)); cv.line(p0[0], p0[1], p1[0], p1[1], c); }
  }
  return k.cv;
}
window.MusePixel = { Cv, iso, sh, hx, OL, NAMED, SLOTS, check, draw };
}
