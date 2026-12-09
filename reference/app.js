// Muse Room：MUSE.md・assets/・data/ からそのまま作った、動く見本（reference implementation）。
// 公開用リポジトリでは reference/ に入る。MUSE.md の文と食い違ったら MUSE.md が正しい。
// 保存先（localStorage）や画面の作りは見本としての一例で、Muse の仕組みに合わせて変えてよい。
{
const ROOT = document.documentElement.dataset.root || ''; // assets/・data/・fonts/ のある場所（reference/ からは ../）
const $ = s => document.querySelector(s);
const top_ = $('#top'), box = $('#roomBox'), stage = $('#stage'), msgT = $('#msgText'), panel = $('#panel'), ov = $('#overlay'), pop = $('#pop');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const P = (a, b, z = 0) => [129 + (a - b) * 16, 81 + (a + b) * 8 - z];
const floorAt = (X, Y) => { const x = (X - 129) / 16, y = (Y - 81) / 8; return [(x + y) / 2, (y - x) / 2]; };

let M, CMD, CH, START, PAL, THEMES, SAMPLES, OFFICIAL;
const IM = {}; // name -> {el, mask, w, h, src}
const now = () => Date.now();

// ---------- loading ----------
const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
function maskOf(el, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.imageSmoothingEnabled = false; x.drawImage(el, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] > 40 ? 1 : 0;
  return m;
}
function recolor(el, map) {
  const c = document.createElement('canvas'); c.width = el.naturalWidth || el.width; c.height = el.naturalHeight || el.height; const x = c.getContext('2d');
  x.drawImage(el, 0, 0); const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
  const pairs = Object.entries(map).map(([f, t]) => [parseInt(f.slice(1), 16), parseInt(t.slice(1), 16)]);
  for (let i = 0; i < d.length; i += 4) {
    const v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    for (const [f, t] of pairs) if (v === f) { d[i] = t >> 16; d[i + 1] = (t >> 8) & 255; d[i + 2] = t & 255; break; }
  }
  x.putImageData(id, 0, 0); return c.toDataURL();
}
function wandFallback() { // MUSE.md 4-1: if toy_wand can't be read, draw a stick and a yellow feather
  const c = document.createElement('canvas'); c.width = 72; c.height = 72; const x = c.getContext('2d');
  x.fillStyle = '#5B3A26'; for (let i = 0; i < 46; i++) x.fillRect(22 + i, 22 + i, 4, 4);
  x.fillStyle = '#F7B23A'; x.fillRect(8, 8, 18, 10); x.fillRect(12, 4, 10, 18);
  return c.toDataURL();
}
async function boot() {
  const getJ = p => fetch(ROOT + p).then(r => r.ok ? r.json() : null).catch(() => null); // palette・themes・custom_samples は なくても うごく
  [M, CMD, CH, START, PAL, THEMES, SAMPLES] = await Promise.all(['assets/manifest.json', 'data/commands.json', 'data/character_sample.json', 'data/start_room.json', 'data/palette.json', 'data/themes.json', 'data/custom_samples.json'].map(getJ));
  OFFICIAL = new Set(Object.keys(M));
  // ユーザーが ふやした 家具（user/manifest.json と user/<なまえ>.png）。公式の manifest には まぜて 読むだけで、書きかえない。おなじ なまえは 公式が かつ
  const UM = await getJ('user/manifest.json');
  if (UM) for (const [n, m] of Object.entries(UM)) if (!M[n] && m && ['furniture', 'wall', 'wallpaper', 'flooring'].includes(m.kind)) M[n] = { ...m, user: true };
  await Promise.all(Object.keys(M).map(async n => {
    const m = M[n], el = await loadImg(ROOT + (m.user ? 'user/' : 'assets/') + n + '.png');
    IM[n] = { el, w: m.w, h: m.h, src: el ? el.src : '', mask: el ? maskOf(el, m.w, m.h) : null };
  }));
  if (!IM.toy_wand.el) { const s = wandFallback(); const el = await loadImg(s); IM.toy_wand = { el, w: 36, h: 36, src: s, mask: maskOf(el, 36, 36) }; }
  const font = new FontFace('Dot', `url(${ROOT}fonts/DotGothic16-Regular.ttf)`); document.fonts.add(font); await font.load().catch(() => {});
  load(); start();
}

// ---------- save ----------
const KEY_CUR = 'muse-room/current';
let S;
const rid = () => 'room_' + Array.from(crypto.getRandomValues(new Uint8Array(12)), v => 'abcdefghijkmnpqrstuvwxyz23456789'[v % 32]).join('');
const dayKey = () => { const d = new Date(now() - 4 * 3600e3); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function fresh() {
  return {
    schemaVersion: 1, roomId: rid(), createdAt: new Date().toISOString(), savedAt: now(), setupDone: false,
    space: { name: '', builtFrom: 'proto', dataVersion: 'proto', mods: [] },
    resident: { name: 'マヌ', avatar: { source: 'sample', name: 'マヌ', description: '見本のマヌルネコ', fingerprint: 'sample', palette: SAMPLE_AV()[0] ? SAMPLE_AV()[0].palette : undefined }, variant: 'normal',
      a: 3.5, b: 3.5, needs: { ...START.resident.needs }, affection: { level: 1, points: 0 }, treatsToday: { date: dayKey(), count: 0 }, petsToday: { date: dayKey(), count: 0 } },
    room: { ...START.room },
    furniture: START.furniture.map((f, i) => ({ id: 'f' + i, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' })),
    treats: [], bowl: 'full', custom: [], theme: null,
    wallet: { coins: CMD.coins.start, dailyDate: '', photoDate: '', lastDrop: now() }, drops: [],
  };
}
function load() {
  try { const id = localStorage.getItem(KEY_CUR); const raw = id && localStorage.getItem(`muse-room/${id}/v1`); if (raw) S = JSON.parse(raw); } catch (e) { S = null; }
  let isNew = false; if (!S || S.schemaVersion !== 1) { S = fresh(); isNew = true; }
  // オーダー家具を 読みこむ（きまりに あわない ものと、ない 家具を 置いている ものは すてる）
  if (!Array.isArray(S.custom)) S.custom = [];
  S.custom = S.custom.filter(r => { const c = checkRecipe(r); if (c.ok && !OFFICIAL.has(c.recipe.name)) { registerCustom(c.recipe); return true; } return false; });
  // いまの 家具リストに ない もの（けされた 公式家具・とどかなかった 家具）は すてずに parked に よけておく。もどってきたら へやに もどす
  if (!Array.isArray(S.parked)) S.parked = [];
  S.parked.push(...S.furniture.filter(f => !M[f.name])); S.furniture = S.furniture.filter(f => M[f.name]);
  S.parked = S.parked.filter(f => { if (!M[f.name] || !fits(f, null)) return true; S.furniture.push(f); return false; });
  if (isNew) setupRoom();
  const R = S.resident; if (R.treatsToday.date !== dayKey()) R.treatsToday = { date: dayKey(), count: 0 };
  // time passed while closed (max 12h)
  const min = Math.min(12 * 60, Math.max(0, (now() - (S.savedAt || now())) / 60000)); passClosed(min);
  S.treats = S.treats.filter(t => t.until > now());
  if (!S.wallet) S.wallet = { coins: CMD.coins.start, dailyDate: '', photoDate: '', lastDrop: now() }; // saves from before coins
  if (!S.drops) S.drops = [];
  // かべがみ・床・窓・ドアが なかった ころの 保存データ：はじめの かべがみ・床に して、はじめの 窓とドアを つける
  if (!S.room) { S.room = { ...START.room }; START.furniture.filter(f => M[f.name].window || M[f.name].door).forEach((f, i) => S.furniture.push({ id: 'fx' + i, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' })); }
  // アバターの いろが なかった ころの 保存データ：いろは おぼえるが、みためは かえない（へやタブで「アバターの いろ」に できる）
  // かべがみ・床が リストに ない ときは いつもの ものを 見せて、なまえは room.parked に とっておく（もどったら もどす）
  for (const k of ['wallpaper', 'flooring']) { const pk = S.room.parked || {}; if (pk[k] && M[pk[k]]) { S.room[k] = pk[k]; delete pk[k]; } if (!M[S.room[k]]) { pk[k] = S.room[k]; S.room[k] = START.room[k]; } if (Object.keys(pk).length) S.room.parked = pk; else delete S.room.parked; }
  if (S.room.palette === undefined) { const pl = paletteOf(S.resident.avatar) || (S.resident.avatar.source === 'sample' && SAMPLE_AV()[0] ? paletteOf(SAMPLE_AV()[0]) : null); S.room.palette = pl; S.room.tint = false; }
  dropCoins();
  save();
}
let saveOff = false; // reset() の あとは 保存しない（とじるときの 保存で 消したデータが もどらない ように）
function save() {
  if (saveOff) return;
  S.savedAt = now(); S.space.name = spaceName();
  try { localStorage.setItem(`muse-room/${S.roomId}/v1`, JSON.stringify(S)); localStorage.setItem(KEY_CUR, S.roomId); } catch (e) { /* private mode: keep going without saving */ }
}
const spaceName = () => `${S.resident.avatar.name || S.resident.name}の部屋`;

// ---------- time ----------
const band = () => { const h = new Date().getHours(); return h >= 5 && h < 10 ? 'あさ' : h >= 10 && h < 16 ? 'ひる' : h >= 16 && h < 19 ? 'ゆうがた' : 'よる'; };
const SKY = { あさ: ['#F4B98F', '#F8CBA6', '#FBE0C6'], ゆうがた: ['#E9875A', '#F0A57A', '#F6C59D'], よる: ['#26305A', '#2E3A6A', '#3E4C80'] };
const LIGHT = { あさ: .95, ひる: 1, ゆうがた: .85, よる: .65 };
// ---------- いろ：窓の 空（時間帯）と アバターの いろ（MUSE.md 1-7） ----------
const hx2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = v => '#' + v.map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const shade = (h, f) => toHex(hx2(h).map(v => v * f));
const cdist = (p, q) => { const a = hx2(p), b = hx2(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
function hsl(h) {
  const [r, g, b] = hx2(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let H = 0, Sa = 0;
  if (mx !== mn) { const d = mx - mn; Sa = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); H = 60 * (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4); }
  return [H, Sa, l];
}
function fromHsl(H, Sa, L) { const f = n => { const k = (n + H / 30) % 12, a = Sa * Math.min(L, 1 - L); return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return toHex([f(0), f(8), f(4)].map(v => v * 255)); }
const isHex = c => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
// アバターの palette（1〜3色）→ { main, sub, accent }。たりない ぶんは main
function paletteOf(av) { const p = ((av && av.palette) || []).filter(isHex).map(c => c.toUpperCase()); return p.length ? { main: p[0], sub: p[1] || p[0], accent: p[2] || p[0] } : null; }
// 家具に つかえる いろに ととのえる：あざやかさ・あかるさを はんいに おさめ、かべ・床と にすぎたら あかるさを ずらし、窓の 空の いろは さける
function normColor(c) {
  const C = PAL.clamp; let [H, Sa, L] = hsl(c);
  if (Sa < C.gray_below) L = clamp(L, ...C.gray_lightness); else { Sa = clamp(Sa, ...C.saturation); L = clamp(L, ...C.lightness); }
  let out = fromHsl(H, Sa, L);
  const near = [S.room.wallpaper, S.room.flooring].map(n => M[n] && M[n].main_color).filter(Boolean);
  if (near.some(m => cdist(out, m) < PAL.near_room)) { L = L > .6 ? L - PAL.near_shift : L + PAL.near_shift; out = fromHsl(H, Sa, L); }
  if (PAL.avoid.some(a => cdist(out, a) < 24)) out = fromHsl((H + 30) % 360, Sa, L);
  return out;
}
let tintMemo = { k: null, v: null };
function curTint() { // いま つかう 3色（「もとの いろ」なら null）
  const rm = S.room; if (!PAL || !rm || !rm.palette || !rm.tint) return null;
  const k = JSON.stringify(rm.palette) + rm.wallpaper + rm.flooring;
  if (tintMemo.k !== k) { const p = rm.palette, v = { main: normColor(p.main), sub: normColor(p.sub || p.main), accent: normColor(p.accent || p.main) }; v.key = v.main + v.sub + v.accent; tintMemo = { k, v }; }
  return tintMemo.v;
}
// manifest の tint { 画像の 色: [わく, もとの 色, 倍率] } → { 画像の 色: あたらしい 色 }
function tintMap(n, tp) {
  const out = {};
  for (const [c, [slot, base, f]] of Object.entries(M[n].tint || {})) {
    const [hT, sT, lT] = hsl(tp[slot]), [, sb, lb] = hsl(base), [, sr, lr] = hsl(PAL.slots[slot].ref);
    out[c] = shade(fromHsl(hT, clamp(sT * (sr ? sb / sr : 1), 0, 1), clamp(lT + lb - lr, .05, .95)), f);
  }
  return out;
}
const SKYC = ['#6FBCE6', '#97D0EE', '#C3E6F5'];
const srcCache = {};
function srcOf(n, b = band()) {
  const I = IM[n]; if (!I || !I.el) return I ? I.src : '';
  const sky = M[n].window && b !== 'ひる', tp = M[n].tint ? curTint() : null;
  if (!sky && !tp) return I.src;
  const k = n + '|' + (sky ? b : '') + '|' + (tp ? tp.key : '');
  if (!srcCache[k]) { const map = tp ? tintMap(n, tp) : {}; if (sky) SKYC.forEach((c, i) => { map[c] = SKY[b][i]; }); srcCache[k] = recolor(I.el, map); }
  return srcCache[k];
}

// ---------- オーダー家具（MUSE.md 1-8）：設計図（レシピ）を proto/pixel.js で ドット絵に する ----------
const CUSTOM_MAX = 30;
const checkRecipe = r => window.MusePixel.check(r, { avoid: PAL ? PAL.avoid : SKYC });
const slotRef = s => PAL ? PAL.slots[s].ref : { main: '#F2A7A0', sub: '#7FB6E0', accent: '#F7D06A' }[s];
function tintOfCv(cv) { // tools/assets.js の tintOf と おなじ
  const out = {}; if (!PAL) return out; const seen = new Set(cv.p.filter(Boolean));
  for (const c of seen) for (const [slot, list] of Object.entries(PAL.family)) for (const b of list) for (const f of PAL.steps) if (!out[c] && shade(b, f) === c) out[c] = [slot, b, f];
  return out;
}
function drawCustom(r, off) {
  const cv = window.MusePixel.draw(r, slotRef, off), sky = new Set((PAL ? PAL.avoid : SKYC).map(c => c.toUpperCase()));
  for (let i = 0; i < cv.p.length; i++) if (cv.p[i] && sky.has(cv.p[i])) { const v = hx2(cv.p[i]); v[2] += v[2] < 255 ? 1 : -1; cv.p[i] = toHex(v); } // 空の いろと おなじ 点は すこし ずらす
  return cv;
}
function registerCustom(r) {
  const put = (n, cv, meta) => { const el = cv.canvas(2); M[n] = { w: cv.w, h: cv.h, ...meta }; const t = tintOfCv(cv); if (Object.keys(t).length) M[n].tint = t; IM[n] = { el, w: cv.w, h: cv.h, src: el.toDataURL(), mask: maskOf(el, cv.w, cv.h) }; };
  const meta = { kind: r.kind, foot: r.foot, H: r.H, label: r.label, group: 'オーダー', custom: true, use: r.use || {} };
  for (const k of ['spot', 'seat', 'perch', 'mount']) if (r[k] !== undefined) meta[k] = r[k];
  if (r.light) { meta.light = true; meta.states = { off: { image: r.name + '_off' } }; put(r.name + '_off', drawCustom(r, true), { kind: 'state', state_of: r.name, foot: r.foot, H: r.H, label: r.label, custom: true }); }
  put(r.name, drawCustom(r, false), meta);
  for (const k of Object.keys(srcCache)) if (k.startsWith(r.name + '|') || k.startsWith(r.name + '_off|')) delete srcCache[k];
}
function unregisterCustom(n) { delete M[n]; delete IM[n]; delete M[n + '_off']; delete IM[n + '_off']; }
// Muse が 設計図を とどける 入り口。きまりに あえば S.custom に 入れて カタログの「オーダー」に ならべる
function receiveFurniture(raw) {
  const c = checkRecipe(raw); if (!c.ok) return c;
  const r = c.recipe;
  if (OFFICIAL.has(r.name) || S.custom.some(x => x.name === r.name)) return { ok: false, reason: 'おなじ なまえの 家具が もう あるよ' };
  if (S.custom.length >= CUSTOM_MAX) return { ok: false, reason: `オーダー家具は ${CUSTOM_MAX}こ までだよ` };
  S.custom.push(r); registerCustom(r); save();
  return { ok: true, name: r.name };
}
const sampleRecipe = n => SAMPLES && SAMPLES.samples.find(r => r.name === n);

// ---------- テーマの へや（MUSE.md 1-9） ----------
const SAMPLE_AV = () => (THEMES && THEMES.samples && THEMES.samples.avatars) || [];
function themeFor(av) { // Muse は アバターを 見て えらぶ。しさくばんは なまえ・せつめいに words が いくつ 入っているかで えらぶ
  if (!THEMES || !av) return null;
  if (av.theme) return THEMES.themes.find(t => t.id === av.theme) || null;
  const txt = `${av.name || ''} ${av.description || ''}`.toLowerCase(); let best = null, bs = 0;
  for (const t of THEMES.themes) { const sc = t.words.filter(w => txt.includes(w.toLowerCase())).length; if (sc > bs) { bs = sc; best = t; } }
  return best;
}
// テーマの 置きかたを たしかめて へやに する：ない・おけない・おおすぎる ものは おとす。ねる・たべる・あそぶ が なければ たす
function starterRoom(theme) {
  const src = theme || START, rule = (THEMES && THEMES.rules) || { max_furniture: 10, max_wall: 5, required: { eat: 'food_bowl_1x1', sleep: { creature: 'cat_bed_1x1', humanoid: 'bed_2x1' }, play: { creature: 'yarn_ball_1x1', humanoid: 'yarn_ball_1x1' } } };
  const out = [], dropped = [];
  for (const f of src.furniture) {
    if (!M[f.name] && f.name.startsWith('my_')) { const r = sampleRecipe(f.name); if (r) receiveFurniture(r); } // しさくばん：Muse の かわりに 見本の 設計図を とどける
    const m = M[f.name]; if (!m || !['furniture', 'wall'].includes(m.kind)) { dropped.push(f.name); continue; }
    const g = { id: 'g' + out.length, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' }, wall = m.kind === 'wall';
    if (wall) { const [z0, z1] = m.mount || [30, 60]; g.z = clamp(g.z, z0, z1); }
    const nWall = out.filter(isWall).length;
    if ((wall ? nWall >= rule.max_wall : out.length - nWall >= rule.max_furniture) || !fits(g, null, out)) { dropped.push(f.name); continue; }
    out.push(g);
  }
  const build = CH.build, has = k => k === 'eat' ? out.some(f => f.name === rule.required.eat) : out.some(f => { const u = (M[f.name].use || {})[k]; return u && (u === 'any' || u === build); });
  for (const k of ['eat', 'sleep', 'play']) {
    if (has(k)) continue;
    const need = rule.required[k], n = typeof need === 'string' ? need : need[build] || need.creature;
    const g = { id: 'g' + out.length, name: n, a: 0, b: 0, z: 0, dir: 'right' };
    const spot = freeOrder().find(([a, b]) => { g.a = a; g.b = b; return fits(g, null, out); });
    if (!spot) return theme ? starterRoom(null) : { room: { ...START.room }, furniture: out, theme: null, dropped };
    out.push(g);
  }
  const room = theme ? { ...theme.room } : { ...START.room };
  if (!M[room.wallpaper] || M[room.wallpaper].kind !== 'wallpaper') room.wallpaper = START.room.wallpaper;
  if (!M[room.flooring] || M[room.flooring].kind !== 'flooring') room.flooring = START.room.flooring;
  return { room, furniture: out, theme: theme ? theme.id : null, dropped };
}
const freeOrder = () => { const o = []; for (let r = 0; r < 8; r++) for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (Math.max(Math.abs(a - 3), Math.abs(b - 3)) === r) o.push([a, b]); return o; };
// はじめての 日：アバターから テーマを えらんで、へや・いろ・オーダー家具を そろえる（アバターが かわっても 作りなおさない。05 の あいだ だけ）
function setupRoom() {
  for (const r of S.custom) unregisterCustom(r.name); S.custom = [];
  const av = R().avatar, th = themeFor(av), st = starterRoom(th);
  S.furniture = st.furniture; S.theme = st.theme;
  S.room = { ...st.room, palette: paletteOf(av), tint: true };
  return st;
}
const themeMsg = () => { const t = THEMES && S.theme && THEMES.themes.find(x => x.id === S.theme); return t ? `${R().avatar.name || nm()}らしい へやを よういしたよ（${t.label}）` : ''; };

// ---------- needs ----------
const R = () => S.resident;
const night = () => band() === 'よる';
function decay(min, awake = true) {
  const n = R().needs, noct = CH.traits.includes('nocturnal');
  n.hunger = clamp(n.hunger - (CH.traits.includes('foodie') ? .8 : .5) * min, 0, 100);
  if (res.pose === 'sleep' && awake) n.sleepy = clamp(n.sleepy - 5 * min, 0, 100); // ねている間：1分で げんき +5（0→80 が 16分）
  else n.sleepy = clamp(n.sleepy + .4 * (noct && night() ? .5 : 1) * min, 0, 100);
  n.play = clamp(n.play + .6 * (noct && night() ? 1.5 : 1) * min, 0, 100);
  n.pet = clamp(n.pet + .5 * min, 0, 100);
}
// とじていた あいだ（12時間まで）：いつもと おなじ はやさで すすめるが、とじている あいだに へった ぶんでは
// 見せる値が 35 より 下がらない（ひらいたら ぜんぶ まっか、に ならない）。げんきが 30 いかなら ねて、げんき 80 まで もどる
function passClosed(min) {
  const n = R().needs, before = { ...n };
  let m = min; if (R().sleeping || n.sleepy >= 70) { const t = Math.min(m, Math.max(0, (n.sleepy - 20) / 5)); n.sleepy -= 5 * t; m -= t; R().sleeping = n.sleepy > 20; }
  const sl = n.sleepy; decay(m, false); if (R().sleeping) n.sleepy = sl;
  for (const g of CMD.gauges.items) {
    const show = v => g.invert ? 100 - v : v, d0 = show(before[g.need]), d1 = show(n[g.need]);
    if (d1 < d0 && d1 < 35) { const d = Math.min(d0, 35); n[g.need] = g.invert ? 100 - d : d; }
  }
}
function addAff(p) { const a = R().affection; a.points += p; a.level = Math.min(5, 1 + Math.floor(a.points / 50)); }
function applyEffect(e = {}, mul = 1) {
  const n = R().needs;
  if (e.hunger) n.hunger = clamp(n.hunger + e.hunger, 0, 100);
  if (e.sleepy) n.sleepy = clamp(n.sleepy + e.sleepy, 0, 100);
  if (e.play) n.play = clamp(n.play + e.play, 0, 100);
  if (e.pet) n.pet = clamp(n.pet + e.pet, 0, 100);
  if (e.affection) addAff(Math.round(e.affection * mul));
}

// ---------- coins (data/commands.json の coins) ----------
const W = () => S.wallet;
const isRoomKind = n => M[n].kind === 'wallpaper' || M[n].kind === 'flooring';
// もようがえは ぜんぶ ただ（コインは ごはん・おやつ だけ）
function earn(v, why) { if (!v) return; W().coins += v; if (why) say(`${why} コイン +${v}`); renderTop(); save(); }
function pay(v) { if (W().coins < v) return false; W().coins -= v; renderTop(); return true; }
const short = v => `コインが たりないよ（あと ${v - W().coins}）`;
function dailyBonus() { // そのひ はじめて ひらいたとき（4:00 で かわる）
  if (W().dailyDate === dayKey()) return; W().dailyDate = dayKey(); earn(CMD.coins.daily.amount, 'きょうの おこづかい！');
}
function dropCoins() { // 1じかんに 1つ、へやの あいている ゆかに おちる（max まで。とじている あいだも たまる）
  const D = CMD.coins.drop, every = D.every_min * 60000;
  let n = Math.floor((now() - W().lastDrop) / every); if (n <= 0) return;
  W().lastDrop += n * every;
  const bl = blockedSet(), [ra, rb] = tileOf(res.a, res.b);
  while (n-- > 0 && S.drops.length < D.max) {
    const free = []; for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (!bl.has(a + ',' + b) && !(a === ra && b === rb) && !S.drops.some(d => d.a === a && d.b === b) && !S.treats.some(t => !t.z && t.a === a && t.b === b)) free.push([a, b]);
    if (!free.length) break; const [a, b] = pick(free); S.drops.push({ id: 'c' + now() + n, a, b });
  }
}
function pickCoin(d) {
  S.drops = S.drops.filter(x => x !== d); const [x, y] = P(d.a + .5, d.b + .5, 6); fx('fx_sparkle', x - 4, y - 8, .8);
  earn(CMD.coins.drop.amount, 'コインを ひろった！');
}

// ---------- room model ----------
const footOf = f => { const m = M[f.name], [fa, fb] = m.foot; return f.dir === 'left' ? [fb, fa] : [fa, fb]; };
const isWall = f => M[f.name].kind === 'wall';
const under = f => !!M[f.name].under;
function blockedSet(ignore) {
  const s = new Set();
  for (const f of S.furniture) { if (f === ignore || isWall(f) || under(f)) continue; const [fa, fb] = footOf(f); for (let i = 0; i < fa; i++) for (let j = 0; j < fb; j++) s.add((f.a + i) + ',' + (f.b + j)); }
  return s;
}
function fits(f, ignore, list = S.furniture) {
  const [fa, fb] = footOf(f);
  if (isWall(f)) { // 右奥の壁（dir right・b＝0）は a に そって、左奥の壁（dir left・a＝0）は b に そって ならぶ
    const L = f.dir === 'left', p = L ? f.b : f.a, w = M[f.name].foot[0];
    if ((L ? f.a : f.b) !== 0 || p < 0 || p + w > 8) return false;
    return !list.some(o => o !== ignore && o !== f && isWall(o) && (o.dir === 'left') === L && p < (L ? o.b : o.a) + M[o.name].foot[0] && (L ? o.b : o.a) < p + w);
  }
  if (f.a < 0 || f.b < 0 || f.a + fa > 8 || f.b + fb > 8) return false;
  for (const o of list) {
    if (o === ignore || o === f || isWall(o) || under(o) !== under(f)) continue;
    const [oa, ob] = footOf(o);
    if (f.a < o.a + oa && o.a < f.a + fa && f.b < o.b + ob && o.b < f.b + fb) return false;
  }
  return true;
}
const fkey = f => { const [fa, fb] = footOf(f); return f.id === 'sun' ? -49 : isWall(f) ? -100 : under(f) ? -50 : f.a + fa / 2 + f.b + fb / 2; };
const tileOf = (a, b) => [clamp(Math.floor(a), 0, 7), clamp(Math.floor(b), 0, 7)];
function bfs(from, goalFn, allowGoalBlocked) {
  const bl = blockedSet(), k = (a, b) => a + ',' + b, prev = new Map([[k(...from), null]]), q = [from];
  while (q.length) {
    const [a, b] = q.shift();
    if (goalFn(a, b)) { const path = []; let c = k(a, b); while (c) { path.unshift(c.split(',').map(Number)); c = prev.get(c); } return path; }
    for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const na = a + da, nb = b + db, kk = k(na, nb);
      if (na < 0 || nb < 0 || na > 7 || nb > 7 || prev.has(kk)) continue;
      if (bl.has(kk) && !(allowGoalBlocked && goalFn(na, nb))) continue;
      prev.set(kk, k(a, b)); q.push([na, nb]);
    }
  }
  return null;
}
// ランプ（manifest の light）：ひる いがいは 明かりを つけて、へやを 明るくし（＋0.2、1 まで）、まわりの床に 明かりを しく
const lampsOn = () => band() !== 'ひる';
const lamps = () => lampsOn() ? S.furniture.filter(f => M[f.name].light) : [];
const brightness = () => Math.min(1, LIGHT[band()] + (lamps().length ? .2 : 0));
function lampGlow() {
  const t = new Map();
  for (const f of lamps()) for (let a = f.a - 2; a <= f.a + 2; a++) for (let b = f.b - 2; b <= f.b + 2; b++) {
    if (a < 0 || b < 0 || a > 7 || b > 7) continue; const d = Math.max(Math.abs(a - f.a), Math.abs(b - f.b)); if (!d || Math.abs(a - f.a) + Math.abs(b - f.b) > 3) continue;
    const k = a + ',' + b, n = d === 1 ? 'light_glow_1x1' : 'light_glow_dim_1x1'; if (t.get(k) !== 'light_glow_1x1') t.set(k, n);
  }
  return [...t].map(([k, n]) => { const [a, b] = k.split(',').map(Number); return { a, b, n }; });
}
// 日なたは いちばん はじめに 置いてある 窓の まえに 出る（窓が なければ 出ない）
const SUN_OFF = { あさ: [-2, 0], ひる: [-1, 0], ゆうがた: [0, 1] };
const sunlight = () => {
  const o = SUN_OFF[band()], w = S.furniture.find(f => M[f.name].window); if (!o || !w) return null;
  const L = w.dir === 'left', c = Math.floor((L ? w.b : w.a) + M[w.name].foot[0] / 2), along = clamp(c + o[0], 0, 6);
  return L ? { id: 'sun', name: 'sunlight_2x1', a: o[1], b: along, z: 0, dir: 'left' } : { id: 'sun', name: 'sunlight_2x1', a: along, b: o[1], z: 0, dir: 'right' };
};
function useList(kind) {
  const build = CH.build, pref = (CH.uses && CH.uses[kind]) || [];
  const sun = sunlight();
  const ok = [...S.furniture, ...(sun ? [sun] : [])].filter(f => { const u = (M[f.name].use || {})[kind]; return u && (u === 'any' || u === build); });
  return ok.sort((p, q) => (pref.indexOf(p.name) + 1 || 99) - (pref.indexOf(q.name) + 1 || 99));
}

// ---------- resident ----------
const res = { a: 3.5, b: 3.5, z: 0, pose: 'idle', flip: false, path: [], wait: 0, bubble: null, bubbleT: 0, on: null, job: null, frame: 0, hop: null };
const pose = p => CH.poses[p] || (p === 'happy' ? CH.poses.idle : null);
const SUB = { eat: ['sit', 'idle'], ready_1: ['sit'], ready_2: ['idle'], pounce: ['walk_1'], catch: ['happy', 'idle'] }; // MUSE.md 1-4
function poseImg(p) {
  let n = CH.poses[p]; if (!n) for (const s of SUB[p] || ['idle']) if (CH.poses[s]) { n = CH.poses[s]; break; }
  if (p.startsWith('extra:')) n = p.slice(6);
  return n || CH.poses.idle;
}
const varSrc = {};
function resSrc(n) {
  const v = (CH.variants || []).find(x => x.id === R().variant);
  if (!v || !v.recolor || !IM[n].el) return IM[n].src;
  const k = n + ':' + v.id; if (!varSrc[k]) varSrc[k] = recolor(IM[n].el, v.recolor); return varSrc[k];
}
function say(t) { msgT.textContent = t; }
function bubble(n, sec = 2) { res.bubble = n; res.bubbleT = sec; }
function goTo(goalFn, then, allowBlocked) {
  const from = tileOf(res.a, res.b), path = bfs(from, goalFn, allowBlocked);
  if (!path) return false;
  res.z = 0; res.on = null;
  res.path = path.slice(1).map(([a, b]) => [a + .5, b + .5]); res.then = then; return true;
}
function adjacentTo(f) { const [fa, fb] = footOf(f); return (a, b) => { const bl = blockedSet(); if (bl.has(a + ',' + b)) return false; return a >= f.a - 1 && a <= f.a + fa && b >= f.b - 1 && b <= f.b + fb && !(a >= f.a && a < f.a + fa && b >= f.b && b < f.b + fb) && (a >= f.a && a < f.a + fa || b >= f.b && b < f.b + fb); }; }
function useFurniture(f, then) {
  const m = M[f.name];
  return goTo(adjacentTo(f), () => {
    if (m.spot === 'on' || m.spot === 'in') { res.on = f; res.a = f.a + .5; res.b = f.b + .5; res.z = m.seat ?? (m.perch ? m.perch[0] : 0); }
    else face(f.a + .5, f.b + .5);
    then && then();
  });
}
function face(a, b) { const dx = (a - res.a) - (b - res.b); if (Math.abs(dx) > .05) res.flip = dx < 0; }
const nm = () => R().name;
function think() {
  const n = R().needs;
  if (res.pose === 'sleep') { if (n.sleepy > 20) { res.wait = 3; return; } res.pose = 'idle'; R().sleeping = false; say(`${nm()}は めを さました。げんき いっぱい！`); }
  // おなかが すいていても、ごはんが ないときは 1分に1回 おねだりする だけで、ほかの こと（ねる など）を する
  if (n.hunger < 30 && (S.bowl === 'full' || now() - (res.askedAt || 0) > 60000)) {
    const bowl = useList('eat')[0];
    if (!bowl) { res.askedAt = now(); bubble('bubble_dots', 3); say(`${nm()}は おなかが すいている。ごはんざらが ほしいな…`); res.wait = 6; return; }
    if (useFurniture(bowl, () => {
      if (S.bowl === 'full') { res.pose = 'eat'; res.wait = 3; res.job = 'eatbowl'; say(`${nm()}は ごはんを たべている。`); }
      else { res.askedAt = now(); bubble(CH.call_bubble || 'bubble_fish', 3); res.pose = 'idle'; res.wait = 6; say(`${nm()}は ごはんが ほしいみたい。`); }
    })) return;
  }
  if (n.sleepy >= 70 || R().sleeping) {
    const bed = useList('sleep')[0];
    if (!bed) { bubble('bubble_dots', 3); say(`${nm()}は ねむそう。ねどこが ほしいな…`); res.wait = 8; return; }
    if (useFurniture(bed, () => { res.pose = 'sleep'; R().sleeping = true; bubble('bubble_zzz', 4); res.wait = 5; say(`${nm()}は ${M[bed.name].label.replace(/（.*$/, '')}で ねている。`); })) return;
  }
  if (n.play >= 70) {
    const toy = pick(useList('play').slice(0, 2));
    if (toy && useFurniture(toy, () => { res.pose = 'catch'; res.wait = 4; n.play = clamp(n.play - 40, 0, 100); say(`${nm()}は ${M[toy.name].label.replace(/（.*$/, '')}で あそんでいる。`); })) return;
  }
  if (n.pet >= 80) { if (goTo((a, b) => b === 7 || a === 7, () => { bubble('bubble_heart', 3); res.pose = 'idle'; res.wait = 5; say(`${nm()}は なでてほしそうに こっちを みている。`); })) return; }
  const r = Math.random();
  if (r < .35) { const bl = blockedSet(); let t; for (let i = 0; i < 20 && !t; i++) { const a = Math.floor(rnd(0, 8)), b = Math.floor(rnd(0, 8)); if (!bl.has(a + ',' + b)) t = [a, b]; } if (t && goTo((a, b) => a === t[0] && b === t[1], () => { res.pose = 'idle'; res.wait = rnd(2, 5); })) { say(`${nm()}は のそのそ あるいている。`); return; } }
  if (CH.traits.includes('mischief') && Math.random() < .05 && S.mugDay !== dayKey()) { const desk = S.furniture.find(f => f.name === 'desk_2x1'); if (desk && useFurniture(desk, () => { S.mugDay = dayKey(); S.mugOff = true; res.pose = 'idle'; res.wait = 3; bubble('bubble_surprise', 2); say(`${nm()}が マグカップを おとした！`); })) return; }
  if (CH.traits.includes('climber') && r >= .35 && r < .5) { const f = pick(S.furniture.filter(f => M[f.name].perch && !isWall(f))); if (f && goTo(adjacentTo(f), () => { const z = Math.max(...M[f.name].perch); res.hop = { a0: res.a, b0: res.b, z0: 0, a1: f.a + .5, b1: f.b + .5, z1: z, arc: 10, t: 0, dur: .6, done: () => { res.on = f; res.pose = 'sit'; res.wait = rnd(6, 12); } }; say(`${nm()}は ${M[f.name].label.replace(/（.*$/, '')}の うえに のぼった。`); })) return; }
  if (r < .6) { const sp = useList('relax')[0]; if (sp && useFurniture(sp, () => { res.pose = 'sit'; res.wait = rnd(6, 12); say(`${nm()}は ${M[sp.name].label.replace(/（.*$/, '')}で まるくなっている。`); })) return; }
  if (r < .8 && CH.extras && CH.extras.length) { const x = pick(CH.extras); res.pose = 'extra:' + x.pose; res.wait = 3; say(`${nm()}は ${x.label}。`); return; }
  res.pose = 'idle'; res.wait = rnd(3, 6); if (Math.random() < .3) bubble('bubble_dots', 2);
}
function walk(dt) {
  const [ta, tb] = res.path[0], da = ta - res.a, db = tb - res.b, d = Math.hypot(da, db), v = 1.4 * (CH.walk_speed || .6) / .6 * dt * (ui.fast || 1);
  face(ta, tb);
  if (d <= v) { res.a = ta; res.b = tb; res.path.shift(); if (!res.path.length) { const t = res.then; res.then = null; res.pose = 'idle'; t && t(); } }
  else { res.a += da / d * v; res.b += db / d * v; }
  res.frame += dt; if (res.path.length) res.pose = Math.floor(res.frame * 4) % 2 ? 'walk_2' : 'walk_1';
}
function tickRes(dt) {
  if (res.bubbleT > 0 && (res.bubbleT -= dt) <= 0) res.bubble = null;
  if (res.hop) return hopTick(dt);
  if (res.path.length) return walk(dt);
  if (ui.hold) return;
  if (res.wait > 0) { res.wait -= dt; if (res.wait <= 0 && res.job) finishJob(); return; }
  think();
}
function finishJob() {
  const j = res.job; res.job = null;
  if (j === 'eatbowl') { applyEffect(cmd('feed').items.find(i => i.action === 'fill_bowl').effect); S.bowl = 'empty'; bubble('bubble_heart', 2); res.pose = 'idle'; say(`${nm()}は ごはんを たべおわった。`); }
  if (j && j.treat) { const t = j.treat, it = j.item; S.treats = S.treats.filter(x => x !== t); applyEffect(it.effect, CH.traits.includes('foodie') ? 1.5 : it.favorite ? 1.5 : 1); bubble('bubble_heart', 2); res.pose = 'idle'; res.z = 0; res.on = null; say(`${nm()}は ${it.label}を たべた！`); }
  save();
}
function hopTick(dt) { // simple jump arc used for perches and pounce
  const h = res.hop; h.t += dt / h.dur; const t = Math.min(1, h.t);
  res.a = h.a0 + (h.a1 - h.a0) * t; res.b = h.b0 + (h.b1 - h.b0) * t; res.z = h.z0 + (h.z1 - h.z0) * t + Math.sin(Math.PI * t) * h.arc;
  if (t >= 1) { res.hop = null; h.done && h.done(); }
}

// ---------- drawing ----------
const els = new Map();
let draws = [];
function add(d) { draws.push(d); }
function placeImg(n, f, extra = {}) { // furniture-like (foot + H)
  const m = M[n], [x, y] = P(f.a, f.b, f.z || 0), foot = extra.foot || m.foot;
  return { n, x: x - (foot[1] * 16 + 1), y: y - ((m.kind === 'floor' ? 0 : m.H) + 1), ...extra };
}
function build() {
  draws = [];
  const b = band();
  add({ key: 'room', n: 'room_8x8', x: 0, y: 0, k: -1000 });
  const rm = S.room || START.room;
  add({ key: 'floor', n: rm.flooring, x: 0, y: 0, k: -999 });
  add({ key: 'walls', n: rm.wallpaper, x: 0, y: 0, k: -998 });
  const sun = sunlight(); if (sun) add({ ...placeImg('sunlight_2x1', sun, { foot: footOf(sun) }), key: 'sun', k: -49, flip: sun.dir === 'left' });
  for (const g of lampGlow()) add({ ...placeImg(g.n, g), key: `lg${g.a},${g.b}`, k: -49 });
  if (ui.mode === 'edit' && ed.drag) add({ key: 'grid', n: 'grid_overlay_8x8', x: 0, y: 0, k: -60, op: .75 });
  for (const f of S.furniture) {
    if (ui.mode === 'yarn' && f === yr.f) continue;
    let n = f.name;
    if (n === 'food_bowl_1x1' && S.bowl === 'empty') n = 'food_bowl_1x1_empty';
    if (M[n].light && !lampsOn()) n = M[n].states.off.image;
    if (n === 'desk_2x1' && S.mugOff) { if (S.mugDay !== dayKey() && new Date().getHours() >= 5) S.mugOff = false; else n = 'desk_2x1_nomug'; }
    const src = srcOf(n, b), foot = footOf(f), d = placeImg(n, f, { foot });
    add({ ...d, src, key: 'f:' + f.id, k: fkey(f), flip: f.dir === 'left', hit: 'f', ref: f, op: ed.drag && ed.drag.f === f ? .55 : 1 });
  }
  for (const d of S.drops) add({ ...placeImg(CMD.coins.drop.image, d), key: 'c:' + d.id, k: d.a + d.b + 1, hit: 'coin', ref: d });
  for (const t of S.treats) add({ ...placeImg(t.name, t), key: 't:' + t.id, k: (t.on ? fkey(t.on) + .03 : t.a + t.b + 1) });
  if (ui.mode === 'edit' && ed.drag) {
    const f = ed.drag.f, ok = fits(f, null), [fa, fb] = footOf(f);
    if (!isWall(f)) for (let i = 0; i < fa; i++) for (let j = 0; j < fb; j++) add({ ...placeImg(ok ? 'tile_ok_1x1' : 'tile_ng_1x1', { a: f.a + i, b: f.b + j }), key: `tile${i}${j}`, k: -48 });
    if (ed.drag.isNew) { const d = placeImg(f.name, f, { foot: footOf(f) }); add({ ...d, src: srcOf(f.name, b), key: 'ghost', k: 900, flip: f.dir === 'left', op: .6 }); }
  }
  if (ui.mode === 'treat') {
    for (const s of tr.spots) add({ ...placeImg('spot_marker', s), key: `sp${s.a}${s.b}${s.z}`, k: s.on ? fkey(s.on) + .02 : -47, op: s.z ? 0 : 1 });
    for (const s of tr.spots.filter(s => s.z)) { const [x, y] = P(s.a + .5, s.b + .5, s.z); add({ key: `spk${s.a}${s.b}`, n: 'fx_sparkle', x: x - 4, y: y - 14 - (Math.floor(clock * 3) % 2) * 2, k: 950 }); }
    if (tr.ghost) { const g = tr.ghost; if (g.ok && !g.z) add({ ...placeImg('tile_ok_1x1', g), key: 'tok', k: -46 }); add({ ...placeImg(tr.item.image, g), key: 'tg', k: 960, op: .8 }); }
  }
  if (ui.mode === 'yarn') add({ ...placeImg('yarn_ball_1x1', { a: yr.a - .5, b: yr.b - .5 }), src: srcOf('yarn_ball_1x1', b), key: 'yarn', k: yr.a + yr.b, hit: 'yarn' });
  // resident
  if (ui.mode !== 'setup') {
    const n = poseImg(res.pose), m = M[n], [x, y] = P(res.a, res.b, res.z);
    const k = res.on ? fkey(res.on) + (M[res.on.name].spot === 'in' ? -.02 : .02) : res.a + res.b + .01 + (res.z > 0 ? 2 : 0);
    let dx = 0; if (res.pose === 'eat' && !CH.poses.eat) dx = 0;
    const bob = (res.pose === 'eat' && !CH.poses.eat) ? Math.floor(clock * 2.5) % 2 : 0;
    add({ key: 'res', n, src: resSrc(n), x: x - m.anchor[0] + dx, y: y - m.anchor[1] + 1 + bob, k, flip: res.flip, hit: 'res' });
    if (res.bubble) { const B = M[res.bubble], bx = res.flip ? m.w - m.bubble_at[0] : m.bubble_at[0]; add({ key: 'bub', n: res.bubble, x: clamp(x - m.anchor[0] + bx, 0, 258 - B.w), y: Math.max(0, y - m.anchor[1] + m.bubble_at[1] - B.h), k: 990 }); }
    if (ui.mode === 'wand' && wd.exc > 0 && wd.phase !== 'result') {
      // excitement shown in the panel; swish lines near the feather when shaking fast
      if (wd.swish > 0) add({ key: 'sw', n: 'fx_swish', x: wd.X - 22, y: wd.Y - 2, k: 995 });
    }
  }
  for (const fx of fxs) add({ key: 'fx' + fx.id, n: fx.n, x: fx.x, y: fx.y - (fx.rise ? (1 - fx.t / fx.dur) * 6 : 0), k: 998 });
  if (ui.mode === 'wand' && wd.phase !== 'result') { const H = IM.toy_wand, [hx, hy] = M.toy_wand.hotspot; add({ key: 'wand', n: 'toy_wand', src: H.src, x: wd.X - hx * 2, y: wd.Y - hy * 2, w: 72, h: 72, k: 2000 }); }
  if (ui.mode === 'pet') { const [hx, hy] = M.hand_pet.hotspot; add({ key: 'hand', n: 'hand_pet', x: pt.X - hx * 2, y: pt.Y - hy * 2, w: 40, h: 40, k: 2000 }); }
  draws.sort((p, q) => p.k - q.k);
}
function paint() {
  build();
  const seen = new Set();
  draws.forEach((d, i) => {
    seen.add(d.key); let el = els.get(d.key);
    if (!el) { el = new Image(); el.alt = ''; el.draggable = false; stage.appendChild(el); els.set(d.key, el); }
    const src = d.src || IM[d.n].src; if (el.getAttribute('src') !== src) el.src = src;
    const w = d.w || M[d.n].w, h = d.h || M[d.n].h;
    el.style.cssText = `left:${d.x}px;top:${d.y}px;width:${w}px;height:${h}px;z-index:${i};opacity:${d.op ?? 1};${d.flip ? 'transform:scaleX(-1);' : ''}`;
    el.dataset.n = d.n;
  });
  for (const [k, el] of els) if (!seen.has(k)) { el.remove(); els.delete(k); }
  stage.style.filter = `brightness(${brightness()})`;
}
let scale = 1;
function fit() {
  const w = box.clientWidth, h = box.clientHeight; scale = Math.min(w / 258, h / 216);
  stage.style.transform = `translate(${(w - 258 * scale) / 2}px,${(h - 216 * scale) / 2}px) scale(${scale})`;
}
new ResizeObserver(fit).observe(box);
function toDots(e) { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; }
function hitTest(X, Y, kind, tol = 0) {
  for (let i = draws.length - 1; i >= 0; i--) {
    const d = draws[i]; if (d.hit !== kind) continue;
    const I = IM[d.n]; if (!I.mask) continue;
    const w = d.w || I.w, h = d.h || I.h, t = kind === 'res' ? 2 : tol;
    for (let oy = -t; oy <= t; oy++) for (let ox = -t; ox <= t; ox++) {
      let lx = Math.floor(X - d.x + ox), ly = Math.floor(Y - d.y + oy);
      if (d.flip) lx = w - 1 - lx;
      if (lx >= 0 && ly >= 0 && lx < w && ly < h && I.mask[ly * I.w + lx]) return d;
    }
  }
  return null;
}
let fxs = [], fxid = 0;
const fx = (n, x, y, dur = .8, rise = true) => fxs.push({ id: fxid++, n, x, y, t: dur, dur, rise });

// ---------- ui ----------
const ui = { mode: 'view', cmd: null, hold: false, fast: 1 };
const ic = (n, cls = '') => `<img class="ic ${cls}" src="${IM[n].src}" alt="">`;
const gauge = (v, n, col) => `<span class="gauge">${Array.from({ length: n }, (_, i) => `<i style="${i < v ? 'background:' + col : ''}"></i>`).join('')}</span>`;
// ゲージは data/commands.json の gauges のとおり、どれも「いっぱい＝まんぞく」で見せる（保存する値はそのまま）
const LOW_COLOR = '#E0453E';
const gOf = need => CMD.gauges.items.find(g => g.need === need);
const gVal = g => Math.round(g.invert ? 100 - R().needs[g.need] : R().needs[g.need]);
const gLow = v => v <= CMD.gauges.low;
// 名前は 4文字ぶんの はばに 固定して、ゲージの 左はしを そろえる（ひくいときは マスだけ 赤。名前の色・「！」は かえない）
const gBar = (g, n) => { const v = gVal(g); return `<span class="row nw" style="gap:4px"><span class="gl">${esc(g.label)}</span>${gauge(Math.round(v * n / 100), n, gLow(v) ? LOW_COLOR : g.color)}</span>`; };
// ゲージの ウィンドウ：4つの ゲージと、なつき Lv.（ハート）。タップで 04 ステータス
const hearts = lv => `<span class="hearts">${'♥'.repeat(lv)}<span class="off">${'♥'.repeat(5 - lv)}</span></span>`;
const hud = () => `<button class="win hudw" data-act="status" aria-label="ステータス"><div class="hud">${CMD.gauges.items.map(g => `<div class="row">${ic(g.icon, 's')}${gBar(g, 6)}</div>`).join('')}
  <div class="row" style="grid-column:1/-1">${ic((CH.words && CH.words.icon) || 'icon_paw', 's')}<span class="row nw" style="gap:4px"><span class="gl">なつき</span>${hearts(R().affection.level)}<span>Lv.${R().affection.level}</span></span></div></div></button>`;
const hhmm = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
function topBar(left, right) { top_.innerHTML = `<button class="win nw" data-act="status" aria-label="ステータス" style="flex:1 1 auto;min-width:0">${left}</button>${right}`; fitName(); }
// 名前が 長いときは 文字を 小さくして ウィンドウに おさめる（11px まで。それでも 入らなければ …）
// 1行で 12px まで 小さくしても 入らなければ、11px で 2行に する（それでも 入らなければ …）
function fitText(el, max, min1) {
  if (!el) return; el.classList.remove('two'); let f = max; el.style.fontSize = f + 'px';
  while (el.scrollWidth > el.clientWidth && f > min1) el.style.fontSize = (--f) + 'px';
  if (el.scrollWidth > el.clientWidth) { el.style.fontSize = '11px'; el.classList.add('two'); }
}
const fitName = () => fitText(document.getElementById('nm'), 16, 12);
function renderTop() { // the same on every screen: no mode name, no buttons (MUSE.md 4)
  topBar(`<div class="row t16 nw" style="min-width:0;width:100%">${ic((CH.words && CH.words.icon) || 'icon_paw')}<span class="nw" id="nm" style="flex:1;min-width:0;text-align:left">${esc(nm())}</span></div>`,
    `<div class="win" style="flex:none;padding:0 10px"><div class="row t16 nw" id="coins">${ic(CMD.coins.icon, 's')}${W().coins}</div></div><div class="win" style="flex:none;padding:0 10px"><div class="row t16 nw">${ic(band() === 'よる' ? 'icon_moon' : 'icon_sun', 's')}${hhmm()}</div></div>`);
}
const cmd = id => CMD.commands.find(c => c.id === id);
// effect は保存する値の増減。ゲージは見せる向きに直す（pet −15 → しあわせ +15）
// なつき（affection）は 画面に出さない
const effPairs = e => Object.entries(e || {}).filter(([k]) => gOf(k)).map(([k, v]) => { const g = gOf(k); if (g && g.invert) v = -v; return [g ? g.label : 'なつき', `${v > 0 ? '+' : '−'}${Math.abs(v)}`]; });
const effText = e => effPairs(e).map(([l, v]) => `${l} ${v}`).join('・');
// メニューの1マス：1行目 ふえるもの、2行目 へるもの（赤）。ゲージは アイコン＋数、なつきは 文字
const effChip = (k, v) => { const g = gOf(k); return `<span class="row nw" style="gap:1px">${g ? ic(g.icon, 'xs') : 'なつき'}${v}</span>`; };
const effLines = e => { const ps = Object.entries(e || {}).filter(([k]) => gOf(k)).map(([k, v]) => { const g = gOf(k); return [k, g && g.invert ? -v : v]; });
  const up = ps.filter(([, v]) => v > 0), dn = ps.filter(([, v]) => v < 0), line = (a, cls) => a.length ? `<span class="row t12 nw ${cls}" style="gap:6px;line-height:14px">${a.map(([k, v]) => effChip(k, (v > 0 ? '+' : '−') + Math.abs(v))).join('')}</span>` : '';
  return line(up, 'sub') + line(dn, 'low'); };
function itemOff(it) {
  if (it.tired && R().needs.sleepy >= it.tired) return `${nm()}は つかれて ねむそう。ねて げんきに なったら あそべるよ`;
  if (it.price && W().coins < it.price) return short(it.price);
  if (it.limit === 'treat' && R().treatsToday.count >= CMD.limits.treat.per_day) return 'おやつは きょうは もう おしまい。あしたの 4:00 に もどるよ';
  if (it.action === 'yarn' && !S.furniture.some(f => f.name === 'yarn_ball_1x1')) return 'へやに けいとだまが ないよ。もようがえで おいてね';
  return '';
}
function renderPanel() {
  const m = ui.mode;
  if (m === 'view') panel.innerHTML = `<div class="win" style="flex:none;height:112px"><div class="cmd">${CMD.commands.map(c => `<button data-cmd="${c.id}">${ic(c.icon)}${esc(c.label)}</button>`).join('')}</div></div>${hud()}`;
  else if (m === 'menu') {
    const c = cmd(ui.cmd), left = CMD.limits.treat.per_day - R().treatsToday.count;
    const right = c.id === 'feed' ? `<span class="row t12 nw">おやつ あと${left}かい <span class="dots">${[0, 1, 2].map(i => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span></span>`
      : c.id === 'play' ? `<span class="t12">${gBar(gOf('play'), 8)}</span>` : '';
    panel.innerHTML = `<div class="win"><div class="hd"><span class="row t12 nw">${ic(c.icon, 's')}${esc(c.label)}</span>${right}</div>
      <div class="grid">${c.items.map(it => `<button data-item="${it.id}" class="${itemOff(it) ? 'off' : ''}"><span class="th">${it.icon ? `<img src="${IM[it.icon].src}" style="width:28px;height:28px" alt="">` : `<img src="${IM[it.image].src}" style="width:${M[it.image].w * 1.1}px" alt="">`}</span>
        <span style="min-width:0"><span class="row t16 nw" style="gap:6px"><span style="overflow:hidden;text-overflow:ellipsis;min-width:0">${it.favorite ? '<span style="color:#E8726A">♥</span>' : ''}${esc(it.label)}</span>${it.price ? `<span class="row t12 nw sub" style="gap:1px;margin-left:auto;flex:none">${ic(CMD.coins.icon, 'xs')}${it.price}</span>` : ''}</span>${it.effect ? effLines(it.effect) : `<span class="t12 sub nw" style="display:block;line-height:14px">${esc(it.text || '')}</span>`}</span></button>`).join('')}</div>
      <div class="back"><button data-act="menu-back">${ic('icon_back', 's')}もどる</button></div></div>`;
  }
  else if (m === 'treat') panel.innerHTML = modePanel('ゆびで おやつを うごかして はなす', 'きいろい マス・キラキラの ところに おける', 'やめる') + hud();
  else if (m === 'pet') panel.innerHTML = modePanel(gBar(gOf('pet'), 8), 'あたま・ほっぺが すき。しっぽは いや') + hud();
  else if (m === 'yarn') panel.innerHTML = modePanel('ゆびで はじいて ころがす', 'かぐに あたると はねかえる') + hud();
  else if (m === 'wand') {
    if (wd.phase === 'result') panel.innerHTML = `<div class="win"><div class="t16" style="text-align:center">けっか</div>
      <div class="t16" style="display:grid;grid-template-columns:1fr auto 1fr auto;gap:2px 12px;margin:6px 0">
       <span>つかまえた</span><span>${wd.catches}かい</span><span>すかっ</span><span>${wd.misses}かい</span>
       ${effPairs(cmd('play').items.find(i => i.action === 'wand').effect).map(([l, v]) => `<span>${esc(l)}</span><span class="${v[0] === '−' ? 'low' : ''}">${v}</span>`).join('')}<span>${esc(CMD.coins.label)}</span><span>+${wd.catches * CMD.coins.wand_catch}</span></div>
      <div class="row" style="gap:10px"><button class="win hot btn" data-act="wand-again"><span class="t16 nw">▶ もういっかい</span></button><button class="win btn" data-act="mode-end"><span class="row t16 nw">${ic('icon_close', 's')}おわる</span></button></div></div>`;
    else panel.innerHTML = modePanel(`<span id="wexc">わくわく ${gauge(Math.floor(wd.exc), 5, '#F7B23A')}</span>　つかまえた ${wd.catches}/5`, wandTip()) + hud();
  }
  else if (m === 'edit') renderCatalog();
}
const modePanel = (t, tip, btn = 'おわる') => `<div class="win" style="flex:none;height:136px;padding:8px 14px"><div class="t16 nw">${t}</div><div class="t12 sub nw" id="mtip" style="margin-top:4px">${tip}</div>
  <button class="win btn" data-act="mode-end" style="margin-top:8px;min-height:44px"><span class="row t16 nw">${ic('icon_close', 's')}${btn}</span></button></div>`;
function render() { renderTop(); renderPanel(); }
let toastT;
function toast(t) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; $('#app').appendChild(el); } el.textContent = t; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 1800); }

// clicks on buttons
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cmd) { const c = cmd(b.dataset.cmd); if (c.action === 'edit') return enterEdit(); ui.mode = 'menu'; ui.cmd = c.id; say(`${c.label}：なにを する？`); render(); return; }
  if (b.dataset.item) { const it = cmd(ui.cmd).items.find(x => x.id === b.dataset.item), off = itemOff(it); if (off) return say(off); return doItem(it); }
  const a = b.dataset.act;
  if (a === 'menu-back') { ui.mode = 'view'; say(idleMsg()); render(); }
  if (a === 'mode-end') endMode();
  if (a === 'wand-again') startWand();
  if (a === 'edit-cancel') exitEdit(false);
  if (a === 'edit-done') exitEdit(true);
  if (a === 'rot') rotateSel();
  if (a === 'del') deleteSel();
  if (a === 'ok') { ed.sel = null; pop.style.display = 'none'; }
  if (a === 'tab') { ed.tab = b.dataset.tab; ed.page = 0; renderCatalog(); }
  if (a === 'pg') { ed.page += +b.dataset.d; renderCatalog(); }
  if (a === 'close-ov') closeOv();
  if (a === 'status' && (ui.mode === 'view' || ui.mode === 'menu')) openStatus();
  if (a === 'setup-done') finishSetup();
  if (a === 'avatar') pickSampleAvatar(b.dataset.v);
  if (a === 'order-pick') orderPreview(b.dataset.i);
  if (a === 'order-back') openOrder();
  if (a === 'order-ok') orderOk();
  if (a === 'redraw') toast('しさくばんは みほんの すがたで くらします');
  if (a === 'coat') { R().variant = b.dataset.v; showSetup(); }
  if (a === 'shoot') shoot();
  if (a === 'share-now') sharePhoto();
});
const idleMsg = () => `${nm()}に なにを する？`;

function doItem(it) {
  const act = it.action;
  if (act === 'fill_bowl') {
    const bowl = S.furniture.find(f => f.name === 'food_bowl_1x1');
    ui.mode = 'view'; render();
    if (!bowl) { say('ごはんざらが ないよ。もようがえで おいてね'); enterEdit('food_bowl_1x1'); return; }
    if (S.bowl === 'full') { say('ごはんざらは もう いっぱいだよ'); return; }
    if (!pay(it.price || 0)) { say(short(it.price)); return; }
    S.bowl = 'full'; const [x, y] = P(bowl.a + .5, bowl.b + .5, 10); fx('fx_sparkle', x - 4, y - 8, 1); say('ごはんざらを いっぱいに した。'); save();
    if (R().needs.hunger < 70 && !res.path.length) { R().needs.hunger = Math.min(R().needs.hunger, 29); res.wait = 0; res.job = null; }
    return;
  }
  if (act === 'place_treat') return startTreat(it);
  if (act === 'pet') return startPet(it);
  if (act === 'call') return doCall(it);
  if (act === 'wand') { wd.item = it; return startWand(); }
  if (act === 'yarn') return startYarn(it);
  if (act === 'photo_save' || act === 'photo_share') return openCamera(act);
}
function endMode() {
  const m = ui.mode;
  if (m === 'wand') { if (wd.phase !== 'result' && (wd.catches || wd.misses)) finishWandEffect(); }
  if (m === 'yarn') endYarn();
  if (m === 'pet') { res.pose = 'idle'; }
  ui.mode = 'view'; ui.hold = false; res.wait = 1; say(idleMsg()); render(); save();
}

// ---------- pointer handling on the room ----------
const ptr = { id: null, x0: 0, y0: 0, t0: 0, moved: false, lp: null, hit: null, hist: [] };
const pt = { X: 129, Y: 120 };
box.addEventListener('pointerdown', e => {
  if (ptr.id !== null || e.target.closest('#pop')) return; // the rotate/delete buttons handle their own taps
  ptr.id = e.pointerId; box.setPointerCapture(e.pointerId);
  const [X, Y] = toDots(e); Object.assign(ptr, { x0: e.clientX, y0: e.clientY, t0: now(), moved: false, X0: X, Y0: Y, hist: [[now(), X, Y]] });
  const m = ui.mode;
  if (m === 'view' || m === 'menu') {
    ptr.coin = hitTest(X, Y, 'coin', 3);
    ptr.hit = ptr.coin ? null : hitTest(X, Y, 'res');
  } else if (m === 'edit') editDown(X, Y);
  else if (m === 'treat') treatMove(X, Y);
  else if (m === 'pet') { pt.X = X; pt.Y = Y; }
  else if (m === 'wand') wandMove(X, Y);
  else if (m === 'yarn') ptr.hit = hitTest(X, Y, 'yarn', 3);
});
box.addEventListener('pointermove', e => {
  if (e.pointerId !== ptr.id) { if (ui.mode === 'pet' && e.pointerType === 'mouse') { [pt.X, pt.Y] = toDots(e); } return; }
  const [X, Y] = toDots(e);
  if (!ptr.moved && Math.hypot(e.clientX - ptr.x0, e.clientY - ptr.y0) >= 8) { ptr.moved = true; if (ptr.lp) { clearTimeout(ptr.lp); ptr.lp = null; } }
  ptr.hist.push([now(), X, Y]); if (ptr.hist.length > 12) ptr.hist.shift();
  const m = ui.mode;
  if (m === 'edit') editMove(X, Y);
  else if (m === 'treat') treatMove(X, Y);
  else if (m === 'pet') petMove(X, Y);
  else if (m === 'wand') wandMove(X, Y);
});
function upHandler(e) {
  if (e.pointerId !== ptr.id) return;
  const [X, Y] = toDots(e), m = ui.mode, tap = !ptr.moved && now() - ptr.t0 < 500;
  if (ptr.lp) { clearTimeout(ptr.lp); ptr.lp = null; }
  if ((m === 'view' || m === 'menu') && tap && ptr.coin && e.type === 'pointerup') pickCoin(ptr.coin.ref);
  else if ((m === 'view' || m === 'menu') && tap && ptr.hit && !ptr.used && e.type === 'pointerup') petTap('pon');
  else if (m === 'edit') editUp(X, Y, tap, e.type === 'pointercancel');
  else if (m === 'treat' && e.type === 'pointerup') treatUp(X, Y);
  else if (m === 'pet' && tap && hitTest(X, Y, 'res')) petTap('pon');
  else if (m === 'yarn' && ptr.hit && e.type === 'pointerup') yarnFlick();
  ptr.id = null; ptr.hit = null; ptr.coin = null; ptr.used = false;
}
box.addEventListener('pointerup', upHandler);
box.addEventListener('pointercancel', upHandler);

// ---------- pet ----------
let petLog = [];
function petTap(kind) {
  const n = R().needs; petLog = petLog.filter(t => now() - t < 10000); petLog.push(now());
  if (petLog.length >= 5) { bubble('bubble_angry', 2); say(`${nm()}は なですぎて おこった！`); petLog = []; if (ui.mode === 'pet') ui.mode = 'view', render(); walkAway(); return; }
  if (res.pose === 'sleep') { say(`${nm()}は ねたまま しっぽを うごかした。`); return; }
  const pd = R().petsToday || (R().petsToday = { date: dayKey(), count: 0 }); if (pd.date !== dayKey()) Object.assign(pd, { date: dayKey(), count: 0 });
  const e = { ...cmd('play').items.find(i => i.action === 'pet').effect }; if (pd.count++ >= 20) delete e.affection; applyEffect(e);
  res.pose = 'happy'; res.wait = 1.5; res.path = []; bubble('bubble_heart', 1.5);
  say(kind === 'tail' ? `${nm()}は しっぽを さわられて いやそう。` : `なでなで… ${nm()}は めを ほそめている。`);
  renderPanel(); save();
}
function walkAway() { const [a, b] = tileOf(res.a, res.b); goTo((x, y) => Math.abs(x - a) + Math.abs(y - b) >= 2, () => { res.pose = 'idle'; res.wait = 4; }); }
function startPet() { ui.mode = 'pet'; [pt.X, pt.Y] = [P(res.a, res.b, 30)[0], P(res.a, res.b, 30)[1]]; ui.hold = true; res.path = []; res.wait = 1; say(`${nm()}の うえで ゆびを うごかして なでよう。`); render(); }
let stroke = 0;
function petMove(X, Y) {
  const d = Math.hypot(X - pt.X, Y - pt.Y); pt.X = X; pt.Y = Y;
  const h = hitTest(X, Y, 'res'); if (!h) return;
  const m = M[h.n], ly = Y - h.y; let lx = X - h.x; if (h.flip) lx = m.w - lx;
  stroke += d; if (stroke < 30) return; stroke = 0;
  if (lx < m.w * .3 && ly > m.h * .5) return petTap('tail');
  petTap('pet');
}

// ---------- call ----------
let callLog = [];
function doCall() {
  ui.mode = 'view'; render(); callLog = callLog.filter(t => now() - t < 60000); callLog.push(now());
  const lv = R().affection.level, n = R().needs, name = nm();
  if (callLog.length >= 3) { bubble('bubble_angry', 2); say(`${name}は ぷいっと した。よびすぎ かも。`); return; }
  if (res.pose === 'sleep') { say(`${name}は ねたまま しっぽだけ うごかした。`); return; }
  if (n.play >= 70 || lv >= 3) { bubble('bubble_note', 2); res.wait = 0; goTo((a, b) => b === 7 && a >= 3 && a <= 4 || a === 7 && b >= 3 && b <= 4, () => { res.pose = 'happy'; res.wait = 3; bubble(CH.call_bubble || 'bubble_nya', 2); }); say(n.play >= 70 ? `${name}が はしってきた！` : `${name}が へんじを して、よってきた。`); return; }
  if (lv === 2) { bubble('bubble_dots', 2); say(`${name}は ふりむいて「…」`); return; }
  say(`${name}は みみだけ ぴくっと うごかした。`);
}

// ---------- treats ----------
const tr = { item: null, spots: [], ghost: null };
let shyUntil = 0;
function startTreat(it) {
  ui.mode = 'treat'; tr.item = it; tr.ghost = null;
  const bl = blockedSet(), [ra, rb] = tileOf(res.a, res.b);
  tr.spots = [];
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (!bl.has(a + ',' + b) && !(a === ra && b === rb) && !S.treats.some(t => t.a === a && t.b === b)) tr.spots.push({ a, b, z: 0 });
  for (const f of S.furniture) { const m = M[f.name]; if (m.perch && !isWall(f) && CH.traits.includes('climber')) tr.spots.push({ a: f.a, b: f.b, z: Math.max(...m.perch), on: f }); }
  const c = tr.spots.find(s => !s.z && s.a >= 3 && s.b >= 5) || tr.spots[0];
  if (c) tr.ghost = { ...c, ok: true };
  say('どこに おく？'); render();
}
function spotAt(X, Y) {
  for (const s of tr.spots.filter(s => s.z)) { const [x, y] = P(s.a + .5, s.b + .5, s.z); if (Math.hypot(X - x, Y - y) < 12) return s; }
  const [a, b] = floorAt(X, Y + 4), ta = Math.floor(a), tb = Math.floor(b);
  return tr.spots.find(s => !s.z && s.a === ta && s.b === tb) || null;
}
function treatMove(X, Y) {
  const s = spotAt(X, Y);
  if (s) tr.ghost = { ...s, ok: true };
  else { const [a, b] = floorAt(X, Y + 4); tr.ghost = { a: a - .5, b: b - .5, z: 0, ok: false }; }
  tr.ghost.overRes = !!hitTest(X, Y, 'res');
}
function treatUp(X, Y) {
  const it = tr.item;
  if (W().coins < (it.price || 0)) { say(short(it.price)); ui.mode = 'view'; render(); return; }
  if (hitTest(X, Y, 'res')) {
    if (R().affection.level < 2) { say(`${nm()}は まだ てから たべない（なつき Lv.2 から）`); return; }
    useTreat(); ui.mode = 'view'; render();
    res.path = []; res.pose = 'eat'; res.wait = 2.5; res.job = { treat: null, item: it }; bubble('bubble_heart', 2.5); say(`${nm()}は てから ${it.label}を たべた！`);
    return;
  }
  const s = spotAt(X, Y); if (!s) { say('きいろい マスか キラキラの ところに おいてね'); return; }
  useTreat();
  const t = { id: 'tr' + now(), name: it.image, a: s.a, b: s.b, z: s.z, until: now() + 3600e3, item: it.id }; if (s.on) t.on = s.on; S.treats.push(t);
  const [x, y] = P(s.a + .5, s.b + .5, s.z + 8); fx('fx_sparkle', x - 4, y - 8, 1);
  ui.mode = 'view'; render(); save();
  // the resident notices and comes
  res.job = null; res.wait = 0; bubble('bubble_surprise', 1.5); say(`${nm()}が ${it.label}に きがついた！`);
  const goEat = () => { face(s.a + .5, s.b + .5); res.pose = 'eat'; res.wait = 2.5; res.job = { treat: t, item: it }; say(`${nm()}は ${it.label}を たべている。`); };
  ui.hold = true;
  setTimeout(() => {
    if (now() < shyUntil) { ui.hold = false; say(`${nm()}は かくれたまま でてこない…`); setTimeout(() => { res.wait = 0; }, shyUntil - now()); return; }
    ui.hold = false;
    if (s.on) { const f = s.on; goTo(adjacentTo(f), () => { const [x0] = [res.a]; res.hop = { a0: x0, b0: res.b, z0: 0, a1: f.a + .5, b1: f.b + .5, z1: s.z, arc: 10, t: 0, dur: .6, done: () => { res.on = f; goEat(); } }; }); }
    else if (!goTo((a, b) => a === s.a && b === s.b, goEat)) goEat();
    res.wait = 0;
  }, 900);
}
function useTreat() { const T = R().treatsToday; if (T.date !== dayKey()) Object.assign(T, { date: dayKey(), count: 0 }); T.count++; pay(tr.item.price || 0); }

// ---------- wand ----------
const wd = { item: null };
function startWand() {
  ui.mode = 'wand'; ui.hold = true; res.path = []; res.job = null; res.z = 0; res.on = null;
  const [X, Y] = P(4, 6.5, 12);
  Object.assign(wd, { X, Y, lx: X, ly: Y, exc: 0, catches: 0, misses: 0, phase: 'stalk', left: 30, swish: 0, miss3: 0, t: 0, sp: 0, still: 0, full: 0 });
  say('ゆびで すばやく ふりふり！'); render();
}
// 指は 柄の端（grip）を もつ。羽の先（hotspot）は 指から はなれた ところ（指で かくれない）
const wandOff = () => { const [hx, hy] = M.toy_wand.hotspot, [gx, gy] = M.toy_wand.grip; return [(gx - hx) * 2, (gy - hy) * 2]; };
function wandMove(X, Y) { const [ox, oy] = wandOff(); wd.X = clamp(X - ox, 0, 258); wd.Y = clamp(Y - oy, 0, 216); }
function wandTarget() { const [a, b] = floorAt(wd.X, wd.Y + 6); return { a: clamp(a, .3, 7.7), b: clamp(b, .3, 7.7), onFloor: a > -.3 && b > -.3 && a < 8.3 && b < 8.3 }; }
function tickWand(dt) {
  if (wd.phase === 'result') return;
  wd.left -= dt; wd.t += dt;
  const inst = Math.hypot(wd.X - wd.lx, wd.Y - wd.ly) / dt; wd.lx = wd.X; wd.ly = wd.Y;
  wd.sp += (inst - wd.sp) * (1 - Math.exp(-dt / .25)); // speed over the last ~0.25s
  wd.still = wd.sp < 50 ? wd.still + dt : 0;
  if (wd.sp > 110) { wd.exc = Math.min(5, wd.exc + dt * 2); wd.swish = .25; } else if (wd.still > .8) wd.exc = Math.max(0, wd.exc - dt * .6);
  wd.full = wd.exc >= 5 ? wd.full + dt : 0;
  if (wd.swish > 0) wd.swish -= dt;
  const T = wandTarget(), dist = Math.hypot(T.a - res.a, T.b - res.b);
  if (wd.phase === 'sulk') { if ((wd.sulk -= dt) <= 0) { wd.phase = 'stalk'; renderPanel(); } }
  else if (wd.phase === 'stalk') {
    face(T.a, T.b);
    if (!T.onFloor) { res.pose = 'happy'; }
    else if (wd.exc >= 5 && dist <= 2 && (wd.still > .05 || wd.full > 1.5)) { // pounce when the feather stops (or after 1.5s full)
      wd.phase = 'pounce'; const sx = wd.X, sy = wd.Y;
      res.pose = 'pounce'; res.hop = { a0: res.a, b0: res.b, z0: 0, a1: T.a, b1: T.b, z1: 0, arc: 16, t: 0, dur: .5, done: () => {
        const moved = Math.hypot(wd.X - sx, wd.Y - sy);
        if (moved > 20) { wd.misses++; wd.miss3++; wd.exc = 3; res.pose = 'idle'; say('すかっ！ わくわくが のこって、すぐ また ねらう'); if (wd.miss3 >= 3) { wd.phase = 'sulk'; wd.sulk = 2.5; wd.miss3 = 0; bubble('bubble_angry', 2); say(`${nm()}は すねて ぷいっと した。`); renderPanel(); return; } }
        else { wd.catches++; earn(CMD.coins.wand_catch); wd.miss3 = 0; wd.exc = 2; res.pose = 'catch'; const [x, y] = P(res.a, res.b, 14); fx('fx_impact', x - 8 + (res.flip ? -8 : 8), y - 10, .6, false); say(`つかまえた！ ${nm()}は ごきげん。`); }
        wd.phase = 'land'; wd.landT = .9; renderPanel();
      } };
      say(`いまだ！ ${nm()}が とびかかった！`);
    } else if (wd.exc >= 5 && dist > 2) { const v = 2.2 * dt; res.a += (T.a - res.a) / dist * v; res.b += (T.b - res.b) / dist * v; res.frame += dt; res.pose = Math.floor(res.frame * 6) % 2 ? 'walk_2' : 'walk_1'; }
    else res.pose = wd.exc >= 1 ? (Math.floor(wd.t * 5) % 2 ? 'ready_2' : 'ready_1') : 'idle';
  } else if (wd.phase === 'land') { if ((wd.landT -= dt) <= 0) { wd.phase = 'stalk'; res.pose = 'idle'; } }
  if ((wd.catches >= 5 || wd.left <= 0) && wd.phase !== 'pounce') { wd.phase = 'result'; finishWandEffect(); res.pose = 'happy'; bubble('bubble_note', 3); say(wd.catches ? `つかまえた！ ${nm()}は ごきげん。` : `${nm()}は ちょっと つかれた みたい。`); render(); }
  const mt = document.getElementById('mtip'); if (mt) { const t = wandTip(); if (mt.textContent !== t) mt.textContent = t; }
  const e = document.getElementById('wexc'); if (e) { const v = Math.floor(wd.exc); if (e.dataset.v != v) { e.dataset.v = v; e.innerHTML = `わくわく ${gauge(v, 5, '#F7B23A')}`; } }
}
function wandTip() { return `のこり 0:${String(Math.max(0, Math.ceil(wd.left))).padStart(2, '0')}・${wd.phase === 'sulk' ? 'すねちゃった。すこし まってね' : wd.exc >= 5 ? 'いまだ！ ぴたっと とめて！' : 'すばやく ふって さそおう'}`; }
function finishWandEffect() { applyEffect((wd.item && wd.item.effect) || { play: -40, affection: 3 }); save(); }

// ---------- yarn ----------
const yr = { f: null, a: 0, b: 0, va: 0, vb: 0, flicked: false };
function startYarn() {
  yr.f = S.furniture.find(f => f.name === 'yarn_ball_1x1'); Object.assign(yr, { a: yr.f.a + .5, b: yr.f.b + .5, va: 0, vb: 0, flicked: false, coins: 0 });
  ui.mode = 'yarn'; ui.hold = true; res.path = []; res.job = null; res.z = 0; res.on = null; say('けいとだまを ゆびで はじいてね。'); render();
}
function yarnFlick() {
  const h = ptr.hist, a = h[0], b = h[h.length - 1], dt = Math.max(.03, (b[0] - a[0]) / 1000);
  const [a0, b0] = floorAt(a[1], a[2]), [a1, b1] = floorAt(b[1], b[2]);
  let va = (a1 - a0) / dt, vb = (b1 - b0) / dt; const sp = Math.hypot(va, vb);
  if (sp < .3) { va = rnd(-1, 1); vb = rnd(1, 2); } const k = Math.min(1, 7 / Math.max(sp, .01)); yr.va = va * k; yr.vb = vb * k; yr.flicked = true;
  say(`けいとだまを はじいた！ ${nm()}が おいかける`);
}
function tickYarn(dt) {
  const bl = blockedSet(yr.f);
  const step = (ax) => {
    const na = yr.a + (ax === 'a' ? yr.va * dt : 0), nb = yr.b + (ax === 'b' ? yr.vb * dt : 0);
    if (na < .3 || na > 7.7 || nb < .3 || nb > 7.7 || bl.has(Math.floor(na) + ',' + Math.floor(nb))) { if (ax === 'a') yr.va *= -.7; else yr.vb *= -.7; } else { yr.a = na; yr.b = nb; }
  };
  step('a'); step('b');
  const f = Math.exp(-1.4 * dt); yr.va *= f; yr.vb *= f;
  const d = Math.hypot(yr.a - res.a, yr.b - res.b), moving = Math.hypot(yr.va, yr.vb) > .2;
  if (yr.flicked && d > .7) { const v = 2.4 * dt; res.a += (yr.a - res.a) / d * v; res.b += (yr.b - res.b) / d * v; face(yr.a, yr.b); res.frame += dt; res.pose = Math.floor(res.frame * 6) % 2 ? 'walk_2' : 'walk_1'; }
  else if (yr.flicked) { if (res.pose !== 'catch' && yr.coins < CMD.coins.yarn_max) { yr.coins++; earn(CMD.coins.yarn_catch, `${nm()}が けいとだまを つかまえた！`); } res.pose = 'catch'; face(yr.a, yr.b); if (!moving && Math.random() < dt * .4) { yr.va = rnd(-2, 2); yr.vb = rnd(-2, 2); say(`${nm()}が てで はじきかえした！`); } }
}
function endYarn() {
  const t = [Math.floor(yr.a), Math.floor(yr.b)], f = yr.f, old = { a: f.a, b: f.b }; f.a = t[0]; f.b = t[1];
  if (!fits(f, null)) Object.assign(f, old);
  if (yr.flicked) applyEffect(cmd('play').items.find(i => i.action === 'yarn').effect);
  yr.f = null;
}

// ---------- edit (もようがえ) ----------
const ed = { snap: null, drag: null, sel: null, tab: 'all', page: 0, from: null };
const catalogItems = () => Object.entries(M).filter(([n, m]) => (m.kind === 'furniture' || m.kind === 'wall')).map(([n]) => n);
const roomItems = () => Object.entries(M).filter(([n, m]) => m.kind === 'wallpaper').concat(Object.entries(M).filter(([n, m]) => m.kind === 'flooring')).map(([n]) => n);
const roomSlot = n => M[n].kind === 'wallpaper' ? 'wallpaper' : 'flooring';
function applyRoom(n) {
  const k = roomSlot(n); if (S.room[k] === n) return;
  S.room = { ...S.room, [k]: n }; renderCatalog();
  say(`${shortLabel(n).replace(/^.*：/, '')}に した。`);
}
const shortLabel = n => M[n].label.replace(/（.*$/, '');
function enterEdit(focus) {
  ed.snap = JSON.stringify({ furniture: S.furniture, room: S.room }); ed.sel = null; ed.drag = null; ed.tab = 'all'; ed.page = 0;
  if (focus) { const i = catalogItems().indexOf(focus); ed.page = Math.floor(i / 8); }
  ui.mode = 'edit'; ui.hold = true; res.path = []; res.job = null; res.wait = 1; res.pose = 'idle';
  if (res.on) { res.on = null; res.z = 0; }
  say('かぐを ドラッグして うごかそう。タップで まわす・けす'); render();
}
function exitEdit(keep) {
  if (!keep) { const s0 = JSON.parse(ed.snap); S.furniture = s0.furniture; S.room = s0.room; } // やめる：へやを もとに もどす
  ed.sel = null; ed.drag = null; pop.style.display = 'none';
  ui.mode = 'view'; ui.hold = false;
  // resident must not stand inside furniture
  const bl = blockedSet(), [a, b] = tileOf(res.a, res.b);
  if (bl.has(a + ',' + b)) { const p = bfs([a, b], (x, y) => !bl.has(x + ',' + y), true); if (p) { const [x, y] = p[p.length - 1]; res.a = x + .5; res.b = y + .5; } }
  S.treats = S.treats.filter(t => !bl.has(t.a + ',' + t.b) || t.z);
  S.drops = S.drops.filter(d => !bl.has(d.a + ',' + d.b));
  if (keep) say('もようがえ かんりょう！'); else say(idleMsg());
  if (keep && CH.traits.includes('shy')) { const h = useList('hide')[0]; res.path = []; res.job = null; if (h) useFurniture(h, () => { res.pose = 'sleep'; res.wait = 30; say(`${nm()}は ${M[h.name].label.replace(/（.*$/, '')}に かくれてしまった…`); }); else { res.wait = 30; } shyUntil = now() + 30000; }
  save(); render();
}
// カタログの 1マス。__ で はじまる ものは 家具 では ない マス（オーダーの「＋ たのむ」、へやの いろ）
function slotHtml(n) {
  if (n === '__order') return `<div class="slot order${S.custom.length >= CUSTOM_MAX ? ' off' : ''}" data-n="__order"><span class="plus">＋</span><div class="nm nw">たのむ</div></div>`;
  if (n === '__tint_on' || n === '__tint_off') {
    const on = n === '__tint_on', used = !!S.room.tint === on, tp = on ? (curTint() || paletteNow()) : null;
    const sw = on ? ['main', 'sub', 'accent'].map(k => `<i style="background:${tp[k]}"></i>`).join('') : ['main', 'sub', 'accent'].map(k => `<i style="background:${slotRef(k)}"></i>`).join('');
    return `<div class="slot${used ? ' used' : ''}" data-n="${n}">${used ? '<span class="price row nw">つかってる</span>' : ''}<span class="sw">${sw}</span><div class="nm nw" style="font-size:10px">${on ? 'アバターの いろ' : 'もとの いろ'}</div></div>`;
  }
  const rm = isRoomKind(n), used = rm && S.room[roomSlot(n)] === n, th = rm ? M[n].thumb : n;
  return `<div class="slot${used ? ' used' : ''}" data-n="${n}">${used ? '<span class="price row nw">つかってる</span>' : ''}<img src="${srcOf(th)}" style="height:${rm ? 22 : Math.min(30, M[th].h * .6)}px${rm ? ';top:13px' : ''}" alt=""><div class="nm nw">${esc(shortLabel(n).replace(/^.*：/, ''))}</div></div>`;
}
// 「アバターの いろ」に したときの 3色（いまは もとの いろでも 見本に 出す）
const paletteNow = () => { const t = S.room.tint; S.room.tint = true; tintMemo.k = null; const v = curTint(); S.room.tint = t; tintMemo.k = null; return v; };
function renderCatalog() {
  const own = new Set(Object.values(CH.uses || {}).flat());
  const all = ed.tab === 'room' ? [...(S.room.palette && PAL ? ['__tint_on', '__tint_off'] : []), ...roomItems()]
    : ed.tab === 'order' ? ['__order', ...S.custom.map(r => r.name)]
    : catalogItems().filter(n => ed.tab === 'all' || (ed.tab === 'own' ? own.has(n) : ed.tab === 'wall' ? M[n].kind === 'wall' : M[n].kind === 'furniture'));
  const pages = Math.max(1, Math.ceil(all.length / 8)); ed.page = clamp(ed.page, 0, pages - 1);
  const tabs = [['all', 'すべて'], ['own', (CH.words && CH.words.own_tab) || 'じぶんよう'], ['furn', 'かぐ'], ['wall', 'かべ'], ['room', 'へや'], ['order', 'オーダー']];
  panel.innerHTML = `<div class="win" style="padding:8px 10px">
    <div class="row" style="justify-content:space-between;gap:6px"><div class="tabs" style="margin:0">${tabs.map(([k, l]) => `<button data-act="tab" data-tab="${k}" class="${ed.tab === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
      <div class="pager" style="margin:0;gap:4px"><button data-act="pg" data-d="-1" aria-label="まえ" ${ed.page ? '' : 'disabled'}>◀</button><button data-act="pg" data-d="1" aria-label="つぎ" ${ed.page < pages - 1 ? '' : 'disabled'}>▶</button></div></div>
    <div class="cat" style="margin:6px 0">${all.slice(ed.page * 8, ed.page * 8 + 8).map(slotHtml).join('')}</div>
    <div class="row" style="gap:8px"><button class="win btn" data-act="edit-cancel" style="flex:1"><span class="row t16 nw">${ic('icon_close', 's')}やめる</span></button><button class="win hot btn" data-act="edit-done" style="flex:1.4"><span class="t16 nw">▶ かんりょう</span></button></div></div>`;
}
// へやの いろ：アバターの いろ ⇄ もとの いろ（ただ。「やめる」で もどる）
function setTint(on) { if (!!S.room.tint === on) return; S.room = { ...S.room, tint: on }; tintMemo.k = null; renderCatalog(); say(on ? 'かぐの さしいろを アバターの いろに した。' : 'かぐを もとの いろに もどした。'); }

// ---------- オーダー（しさくばん：Muse の かわりに 見本の 設計図から えらぶ） ----------
const order = { pick: null };
function previewSrc(r) { const tp = curTint(), cv = window.MusePixel.draw(r, k => tp ? tp[k] : slotRef(k)); return { src: cv.canvas(2).toDataURL(), w: cv.w, h: cv.h }; }
const useWords = { sleep: 'ねる', relax: 'くつろぐ', play: 'あそぶ', hide: 'かくれる' };
function openOrder() {
  if (S.custom.length >= CUSTOM_MAX) return say(`オーダー家具は ${CUSTOM_MAX}こ までだよ。いらない ものを しまってね`);
  const th = THEMES && S.theme && THEMES.themes.find(t => t.id === S.theme), have = new Set(S.custom.map(r => r.name)), list = (SAMPLES && SAMPLES.samples) || [];
  const ideas = th ? th.orders : [];
  openOv(`<div class="win"><div class="t16 nw">オーダー：どんな かぐが ほしい？</div><div class="t12 sub">ほんとうの スペースでは Muse に ことばで たのむと、Muse が 設計図を かいて とどける。しさくばんは みほんから えらぶ</div></div>
    ${ideas.length ? `<div class="win"><div class="t12 sub">${esc(th.label)}の へやに おすすめ</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${ideas.map(o => { const i = list.findIndex(r => r.name === o.sample); return `<button class="chip${i < 0 || have.has(o.sample) ? ' off' : ''}" data-act="order-pick" data-i="${i}">${esc(o.idea)}${i < 0 ? '（しさくばんには ない）' : have.has(o.sample) ? '（もう ある）' : ''}</button>`; }).join('')}</div></div>` : ''}
    <div class="win" style="flex:1;min-height:0;overflow:auto"><div class="ogrid">${list.map((r, i) => { const pv = previewSrc(r); return `<button class="oslot${have.has(r.name) ? ' off' : ''}" data-act="order-pick" data-i="${i}"><img src="${pv.src}" style="height:${Math.min(40, pv.h * .7)}px" alt=""><span class="t12 nw">${esc(r.label)}</span>${have.has(r.name) ? '<span class="t12 sub">もう ある</span>' : ''}</button>`; }).join('')}</div></div>
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}やめる</span></button>`, 'light');
}
function orderPreview(i) {
  const list = (SAMPLES && SAMPLES.samples) || [], raw = list[+i]; if (!raw) return toast('しさくばんには まだ ないよ');
  if (S.custom.some(r => r.name === raw.name)) return toast('もう カタログに あるよ');
  const c = checkRecipe(raw); if (!c.ok) return toast(c.reason);
  const r = c.recipe, pv = previewSrc(r), uses = Object.keys(r.use || {}).map(k => useWords[k]).join('・');
  order.pick = raw;
  openOv(`<div class="win" style="text-align:center"><div class="t24 nw">これで いい？</div><div class="t12 sub nw">Muse が とどけた 設計図（しさくばんは みほん）</div></div>
    <div style="flex:1;min-height:80px;display:flex;align-items:center;justify-content:center"><img src="${pv.src}" style="height:min(${pv.h * 3}px,100%);image-rendering:pixelated" alt=""></div>
    <div class="win t16"><div class="nw">${esc(r.label)}</div><div class="t12 sub">${r.kind === 'wall' ? 'かべかけ' : `${r.foot[0]}×${r.foot[1]} マス`}${uses ? `・${uses}` : ''}${r.light ? '・あかり' : ''}</div></div>
    <div class="row" style="gap:8px"><button class="win btn" data-act="order-back" style="flex:1"><span class="row t16 nw">${ic('icon_back', 's')}もどる</span></button><button class="win hot btn" data-act="order-ok" style="flex:1.4"><span class="t16 nw">▶ これで いい</span></button></div>`, 'light');
}
function orderOk() {
  const res_ = receiveFurniture(order.pick); order.pick = null; closeOv();
  if (!res_.ok) return say(res_.reason);
  ed.tab = 'order'; ed.page = Math.floor(S.custom.length / 8); renderCatalog();
  say(`${shortLabel(res_.name)}が とどいた！ オーダーの ところから おいてね`);
}
// catalog → room drag
panel.addEventListener('pointerdown', e => {
  const s = e.target.closest('.slot'); if (!s || ui.mode !== 'edit') return;
  e.preventDefault(); s.setPointerCapture(e.pointerId);
  const n = s.dataset.n, st = { x0: e.clientX, y0: e.clientY, moved: false };
  if (n === '__order') { openOrder(); return; }
  if (n === '__tint_on' || n === '__tint_off') { setTint(n === '__tint_on'); return; }
  if (isRoomKind(n)) { applyRoom(n); return; } // かべがみ・床は タップで とりかえる
  const mv = ev => {
    if (!st.moved && Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) < 8) return;
    if (!st.moved) { st.moved = true; selectF(null); ed.drag = { f: { id: 'f' + now(), name: n, a: 0, b: 0, z: 0, dir: 'right' }, isNew: true, offA: M[n].foot[0] / 2, offB: M[n].foot[1] / 2 }; }
    const [X, Y] = toDots(ev); moveDrag(X, Y + M[n].H * .5);
  };
  const up = ev => {
    s.removeEventListener('pointermove', mv); s.removeEventListener('pointerup', up); s.removeEventListener('pointercancel', up);
    if (!st.moved) { // tap: put it somewhere free near the middle
      const f = { id: 'f' + now(), name: n, a: 0, b: 0, z: isWall({ name: n }) ? Math.round(((M[n].mount || [30, 60])[0] + (M[n].mount || [30, 60])[1]) / 2) : 0, dir: 'right' };
      const order = []; for (let r = 0; r < 8; r++) for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (Math.max(Math.abs(a - 3), Math.abs(b - 3)) === r) order.push([a, b]);
      const wallSpots = []; for (const L of [false, true]) for (let p = 0; p <= 8 - M[n].foot[0]; p += .5) wallSpots.push([L, p]);
      const spot = isWall(f) ? wallSpots.find(([L, p]) => { f.dir = L ? 'left' : 'right'; f.a = L ? 0 : p; f.b = L ? p : 0; return fits(f, null); }) : order.find(([a, b]) => { f.a = a; f.b = b; return fits(f, null); });
      if (spot) { S.furniture.push(f); selectF(f); say(`${shortLabel(n)}を おいた。ドラッグで うごかせるよ`); renderCatalog(); } else say('おける ばしょが ないよ');
      return;
    }
    const r = box.getBoundingClientRect(), inRoom = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    const d = ed.drag; ed.drag = null;
    if (ev.type === 'pointerup' && inRoom && d && fits(d.f, null)) { S.furniture.push(d.f); selectF(d.f); say(`${shortLabel(n)}を おいた。`); renderCatalog(); }
    else if (d) say('そこには おけないよ');
  };
  s.addEventListener('pointermove', mv); s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
});
function moveDrag(X, Y) {
  const f = ed.drag.f;
  if (isWall(f)) { // 指が 部屋の まんなかより 左なら 左奥の壁、右なら 右奥の壁
    const m = M[f.name], w = m.foot[0], L = X < 129, p = clamp(Math.round(((L ? 129 - X : X - 129) / 16 - w / 2) * 10) / 10, 0, 8 - w), [z0, z1] = m.mount || [30, 60];
    f.dir = L ? 'left' : 'right'; f.a = L ? 0 : p; f.b = L ? p : 0; f.z = clamp(Math.round(81 + p * 8 - Y + m.H / 2), z0, z1); return;
  }
  const [a, b] = floorAt(X, Y); f.a = Math.round(a - ed.drag.offA); f.b = Math.round(b - ed.drag.offB);
  const [fa, fb] = footOf(f); f.a = clamp(f.a, 0, 8 - fa); f.b = clamp(f.b, 0, 8 - fb);
}
function editDown(X, Y) { ptr.hit = hitTest(X, Y, 'f'); }
function editMove(X, Y) {
  if (!ptr.moved || !ptr.hit) return;
  if (!ed.drag) { const f = ptr.hit.ref; selectF(null); const [pa, pb] = floorAt(ptr.X0, ptr.Y0); ed.drag = { f, isNew: false, from: { a: f.a, b: f.b, z: f.z, dir: f.dir }, offA: pa - f.a, offB: pb - f.b, dy: 0 }; }
  moveDrag(X, Y);
}
function editUp(X, Y, tap, cancel) {
  if (ed.drag) { const d = ed.drag; ed.drag = null; if (cancel || !fits(d.f, null)) { Object.assign(d.f, d.from); say('そこには おけないよ'); } else { selectF(d.f); say(`${shortLabel(d.f.name)}を うごかした。`); } return; }
  if (tap) selectF(ptr.hit ? ptr.hit.ref : null);
}
function selectF(f) {
  ed.sel = f; if (!f) { pop.style.display = 'none'; return; }
  pop.innerHTML = `<button data-act="rot" aria-label="まわす">${ic('icon_rotate')}</button><button data-act="del" aria-label="けす">${ic('icon_trash')}</button><button data-act="ok" aria-label="きめる">${ic('icon_check')}</button>`;
  pop.style.display = 'flex'; placePop();
}
function placePop() {
  const f = ed.sel; if (!f) return; const [fa, fb] = footOf(f), [x, y] = P(f.a + fa / 2, f.b + fb / 2, M[f.name].H + 10);
  const r = stage.getBoundingClientRect(), b = box.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = clamp(r.left - b.left + x * scale - w / 2, 0, b.width - w) + 'px'; pop.style.top = clamp(r.top - b.top + y * scale - h - 4, 0, b.height - h) + 'px';
}
function rotateSel() {
  const f = ed.sel; if (!f) return; const a0 = f.a, b0 = f.b;
  if (isWall(f)) { // 壁かけの「まわす」は 反対の壁へ うつす
    const d0 = f.dir, z0 = f.z; f.dir = d0 === 'left' ? 'right' : 'left'; f.a = b0; f.b = a0;
    if (!fits(f, null)) { Object.assign(f, { a: a0, b: b0, dir: d0, z: z0 }); say('むこうの かべには おけないよ'); } placePop(); return;
  }
  f.dir = f.dir === 'left' ? 'right' : 'left';
  const near = [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1]].find(([da, db]) => { f.a = a0 + da; f.b = b0 + db; return fits(f, null); });
  if (!near) { f.a = a0; f.b = b0; f.dir = f.dir === 'left' ? 'right' : 'left'; say('ここでは まわせないよ'); }
  placePop();
}
function deleteSel() { const f = ed.sel; if (!f) return; S.furniture = S.furniture.filter(x => x !== f); selectF(null); renderCatalog(); say(`${shortLabel(f.name)}を しまった。`); }

// ---------- overlays: 04 status, 05 setup, camera ----------
function openOv(html, cls = '') { ov.className = 'on ' + cls; ov.innerHTML = html; }
function closeOv() { ov.className = ''; ov.innerHTML = ''; if (ui.mode === 'camera') { ui.mode = 'view'; render(); } }
function openStatus() {
  const n = R().needs, a = R().affection, v = (CH.variants || []).find(x => x.id === R().variant);
  const bar = g => { const p = gVal(g), low = gLow(p), c = low ? LOW_COLOR : g.color; return `<div class="row t16" style="justify-content:space-between;gap:6px">${ic(g.icon)}<span style="flex:1" class="nw">${esc(g.label)}</span><span class="gauge stbar">${Array.from({ length: 10 }, (_, j) => `<i style="${j < Math.round(p / 10) ? 'background:' + c : ''}"></i>`).join('')}</span><span class="t12" style="width:34px;text-align:right">${p}%</span></div>`; };
  const mood = n.hunger < 30 ? 'おなかが すいている。「ごはん」を あげよう' : n.sleepy >= 70 ? 'ねむたい きぶん。そっと しておこう' : n.play >= 70 ? 'いまは あそびたい きぶん。<br>「あそぶ」で ねこじゃらしを ふってあげよう！' : n.pet >= 80 ? 'なでてほしい きぶん' : 'のんびり した きぶん';
  const face = poseImg('idle');
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px;max-height:100%">
    <div class="row" style="gap:14px"><div style="width:76px;height:60px;background:#F2E0BC;border:2px solid #C9A57A;overflow:hidden;flex:none;position:relative"><img src="${resSrc(face)}" style="position:absolute;left:4px;top:4px;width:68px;height:52px;image-rendering:pixelated" alt=""></div>
    <div style="min-width:0"><div class="t24 nw" id="stName">${esc(nm())}</div><div class="t12 sub nw">${esc(CH.species)}・${esc(v ? v.label : '')}</div><div class="t12 nw">なつき Lv.${a.level} <span style="color:#E8726A">${'♥'.repeat(a.level)}${'♡'.repeat(5 - a.level)}</span></div></div></div>
    <div style="border-top:2px dashed #C9A57A"></div>
    ${CMD.gauges.items.map(bar).join('')}
    <div class="t12 sub">どれも いっぱいほど まんぞく。へって あかく なったら おせわしよう</div>
    <div class="win dark t12" style="padding:8px 12px">${mood}</div>
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button>
    <div class="t12 sub nw" style="text-align:right">${esc(spaceName())}　へやID ${esc(S.roomId)}</div></div>`);
  fitText(document.getElementById('stName'), 24, 14);
}
function showSetup() {
  ui.mode = 'setup';
  const vs = CH.variants || [], img = poseImg('idle'), avs = SAMPLE_AV(), cur = R().avatar.sample || (avs[0] && avs[0].id);
  openOv(`<div class="win" style="text-align:center"><div class="t24 nw">アバターが ひっこしてきた！</div><div class="t12 sub nw" id="spName">きょうから ここは「${esc(spaceName())}」</div><div class="t12 nw" id="thMsg">${esc(themeMsg() || 'へやを よういしたよ')}</div></div>
    ${avs.length ? `<div class="win"><div class="t12 sub">アバター（しさくばんの みほん。すがたは マヌの まま）</div><div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${avs.map(v => `<button class="win avb ${v.id === cur ? 'hot' : ''}" data-act="avatar" data-v="${v.id}"><span class="sw">${v.palette.map(c => `<i style="background:${c}"></i>`).join('')}</span>${v.id === cur ? '▶' : ''}${esc(v.label)}</button>`).join('')}</div></div>` : ''}
    <div style="flex:1;min-height:90px;display:flex;align-items:center;justify-content:center"><img src="${resSrc(img)}" style="height:min(104px,100%);aspect-ratio:68/52;image-rendering:pixelated" alt=""></div>
    <div class="win"><div class="row" style="justify-content:space-between"><label style="flex:1;min-width:0"><span class="t12 sub">なまえ</span><input id="nameIn" class="input" maxlength="10" value="${esc(R().name)}"></label>
      <button class="row t12" data-act="redraw" style="border:2px solid #C9A57A;padding:6px 8px;background:#FFF8E8;min-height:40px;flex:none">${ic('icon_rotate', 's')}つくりなおす</button></div></div>
    ${vs.length ? `<div class="win"><div class="t12 sub">いろちがい</div><div class="row" style="gap:6px;margin-top:6px">${vs.map(v => `<button class="win coat ${v.id === R().variant ? 'hot' : ''}" data-act="coat" data-v="${v.id}"><img src="${IM[v.preview].src}" alt="">${v.id === R().variant ? '▶' : ''}${esc(v.label)}</button>`).join('')}</div></div>` : ''}
    <button class="win hot btn" data-act="setup-done"><span class="t24 nw">▶ このこと くらす</span></button>`, 'light');
  const inp = $('#nameIn'); inp.addEventListener('input', () => { R().name = inp.value.trim() || 'マヌ'; R().avatar.name = R().name; $('#spName').textContent = `きょうから ここは「${spaceName()}」`; });
}
// しさくばん：みほんの アバターを えらぶと、その アバターの テーマ・いろで へやを 作りなおす（05 の あいだ だけ）
function pickSampleAvatar(id) {
  const v = SAMPLE_AV().find(x => x.id === id); if (!v) return;
  R().avatar = { source: 'sample', name: v.name, description: v.description, fingerprint: 'sample:' + v.id, palette: v.palette.slice(), sample: v.id };
  R().name = v.name; setupRoom(); res.a = 3.5; res.b = 3.5; showSetup();
}
function finishSetup() { S.setupDone = true; W().dailyDate = dayKey(); closeOv(); ui.mode = 'view'; document.title = spaceName(); save(); const t = themeMsg(); say(`${nm()}が ひっこしてきた！${t ? ' ' + t : ''}`); render(); }
// camera
let camAct = null, photoUrl = null;
function openCamera(act) {
  camAct = act; ui.mode = 'camera';
  openOv(`<div class="t12" style="text-align:center;color:#FFF4DC">しゃしん：${act === 'photo_save' ? 'ほぞん' : 'シェア'}</div>
    <div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center"><img id="camPrev" style="max-width:100%;max-height:100%;image-rendering:pixelated" alt=""></div>
    <div class="t12" style="text-align:center;color:#E8C48E">ボタンや ゲージは うつらない</div>
    <div class="row" style="justify-content:space-between;padding:0 10px"><button data-act="close-ov" class="row t16" style="color:#FFF4DC;min-height:44px">${ic('icon_close', 's')}やめる</button>
    <button data-act="shoot" aria-label="シャッター" style="width:72px;height:72px;border-radius:50%;background:#FFF4DC;border:5px solid #3A2820;box-shadow:inset 0 0 0 5px #F08F76"></button><span style="width:80px"></span></div>`, 'photo');
  snapshot().then(u => { const i = $('#camPrev'); if (i) i.src = u; });
}
async function snapshot() {
  const c = document.createElement('canvas'); c.width = 516; c.height = 432 + 40; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.fillStyle = '#F2E0BC'; x.fillRect(0, 0, c.width, c.height);
  x.filter = `brightness(${brightness()})`;
  for (const d of draws) {
    if (['grid', 'ghost', 'wand', 'hand'].includes(d.key) || d.key.startsWith('tile') || d.key.startsWith('sp')) continue;
    const el = els.get(d.key); if (!el || !el.complete) continue;
    const w = (d.w || M[d.n].w) * 2, h = (d.h || M[d.n].h) * 2;
    x.save(); x.globalAlpha = d.op ?? 1; if (d.flip) { x.translate(d.x * 2 + w, d.y * 2); x.scale(-1, 1); x.drawImage(el, 0, 0, w, h); } else x.drawImage(el, d.x * 2, d.y * 2, w, h); x.restore();
  }
  x.filter = 'none'; x.fillStyle = '#3A2820'; x.font = '20px Dot'; const d = new Date();
  x.fillText(`${spaceName()}　${d.getMonth() + 1}/${d.getDate()} ${band()} ${hhmm()}`, 16, 432 + 28);
  return c.toDataURL('image/png');
}
async function shoot() {
  photoUrl = await snapshot();
  if (W().photoDate !== dayKey()) { W().photoDate = dayKey(); earn(CMD.coins.photo.amount, 'きょう はじめての しゃしん！'); }
  const share = camAct === 'photo_share';
  openOv(`<div class="card"><img src="${photoUrl}" alt="しゃしん"></div>
    <div class="win t12">${share ? 'シェアの がめんを ひらきます。ひらかないときは しゃしんを ながおしして ほぞんしてね' : 'しゃしんを ながおしして ほぞんしてね（しさくばんは ダウンロードできない ばあいが あります）'}</div>
    <div class="row" style="gap:8px">${share ? `<button class="win hot btn" data-act="share-now"><span class="row t16">${ic('icon_share', 's')}シェア</span></button>` : `<a class="win hot btn" href="${photoUrl}" download="${esc(spaceName())}.png" style="text-decoration:none;color:#fff"><span class="row t16">${ic('icon_save', 's')}ほぞん</span></a>`}
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'photo');
  if (share) sharePhoto();
}
async function sharePhoto() {
  try { const b = await (await fetch(photoUrl)).blob(); const file = new File([b], 'room.png', { type: 'image/png' }); await navigator.share({ files: [file], title: spaceName() }); }
  catch (e) { toast('この がめんでは シェアできない'); }
}

// ---------- loop ----------
let last = 0, clock = 0, saveT = 0, topT = 0;
function frame(t) {
  const dt = Math.min(.1, (t - (last || t)) / 1000); last = t; clock += dt;
  if (ui.mode !== 'setup') {
    decay(dt / 60 * (ui.fast || 1));
    if (ui.mode === 'wand') { if (res.hop) hopTick(dt); tickWand(dt); if (res.bubbleT > 0 && (res.bubbleT -= dt) <= 0) res.bubble = null; }
    else if (ui.mode === 'yarn') tickYarn(dt);
    else tickRes(dt);
    fxs = fxs.filter(f => (f.t -= dt) > 0);
    S.treats = S.treats.filter(t => t.until > now());
    if ((saveT += dt) > 5) { saveT = 0; save(); }
    if ((topT += dt) > 1) { topT = 0; if (ui.mode === 'view' || ui.mode === 'menu') { dropCoins(); dailyBonus(); } if (ui.mode !== 'setup') renderTop(); if (ui.mode === 'view' || ui.mode === 'menu') { renderTop(); if (ui.mode === 'view') panel.querySelectorAll('.win')[1].outerHTML = hud(); } }
  }
  paint(); if (ed.sel) placePop();
  requestAnimationFrame(frame);
}
function start() {
  res.a = R().a ?? 3.5; res.b = R().b ?? 3.5; document.title = spaceName();
  render(); fit(); say(idleMsg());
  if (!S.setupDone) showSetup();
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { R().a = res.a; R().b = res.b; save(); });
  window.receiveFurniture = raw => { const r = receiveFurniture(raw); if (ui.mode === 'edit') renderCatalog(); return r; }; // Muse が 設計図を とどける 入り口
  window.__proto = { S: () => S, ui, res, wd, tr, ed, yr, P, scale: () => scale, save, renderTop, dropCoins, wandOff, passClosed, lampGlow, brightness, lampsOn, receiveFurniture, starterRoom, themeFor, setupRoom, curTint, srcOf, THEMES: () => THEMES, SAMPLES: () => SAMPLES, M: () => M, fits, reset: () => { saveOff = true; localStorage.clear(); location.reload(); }, putSave: d => { saveOff = true; localStorage.setItem(`muse-room/${d.roomId}/v1`, JSON.stringify(d)); location.reload(); } };
}
boot();
}
