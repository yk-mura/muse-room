// Muse Room：MUSE.md・assets/・data/ からそのまま作った、リファレンス実装（reference implementation）。
// 公開用リポジトリでは reference/ に入る。MUSE.md の文と食い違ったら MUSE.md が正しい。
// スペースは この ファイルを かえずに つかう（「0-1」）。スペースごとに ちがう ところは window.MUSE_ROOM で わたす：
//   root（assets/・data/・fonts/ の 場所）・userRoot（user/ の 場所）・storage（{ get, set, remove }。なければ localStorage）・debug（デバッグを 出すか）
{
const HOST = window.MUSE_ROOM || {};
const ROOT = HOST.root ?? (document.documentElement.dataset.root || ''); // assets/・data/・fonts/ のある場所（reference/ からは ../）
const UROOT = HOST.userRoot ?? ROOT; // user/manifest.json・user/*.png・user/character.json の ある 場所（スペースの なか）
const OWN_STORE = !!HOST.storage; // ホストページの ストレージ。読めない ときは 上書きしない（localStorage が つかえない ときは 保存なしで あそぶ）
const store = HOST.storage || { get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v), remove: k => localStorage.removeItem(k) };
const DEBUG = HOST.debug === true || (HOST.debug === undefined && document.documentElement.dataset.debug === '1');
// 画面ぜんたいは 画面に あわせて 出す。ひろげる・ちぢめる・ページの スクロールは しない（中に ながい リストが ある ウィンドウだけ その中で スクロール）
const scrollable = el => { for (; el && el !== document.body; el = el.parentElement) { const o = getComputedStyle(el).overflowY; if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 1) return true; } return false; };
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !scrollable(e.target)) e.preventDefault(); }, { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0', ';'].includes(e.key)) e.preventDefault(); });
const $ = s => document.querySelector(s);
const top_ = $('#top'), box = $('#roomBox'), stage = $('#stage'), msgT = $('#msgText'), panel = $('#panel'), ov = $('#overlay'), pop = $('#pop');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const P = (a, b, z = 0) => [129 + (a - b) * 16, 81 + (a + b) * 8 - z];
const floorAt = (X, Y) => { const x = (X - 129) / 16, y = (Y - 81) / 8; return [(x + y) / 2, (y - x) / 2]; };

let M, CMD, CH, START, PAL, THEMES, SAMPLES, OFFICIAL, SEA;
const IM = {}; // name -> {el, mask, w, h, src}
const dotsMemo = {}, maskMemo = {}, lightMemo = { k: null }; // あかり用：1ドット＝1点の 絵・ガラス・光る ところ
const now = () => Date.now();

// ---------- loading ----------
// 起動の 堅牢性（「0-4」の 9・付録 A）：どれか 1つの 取得が とどこおっても、だまって 止まらない。?test=1 では 時間を みじかく する
const LOADT = /[?&]test=1\b/.test(location.search) ? { json: 1500, img: 1500, font: 1500, slow: 4000, all: 20000 } : { json: 10000, img: 12000, font: 8000, slow: 20000, all: 60000 };
const LOAD_TRIES = 2, LOAD_PAR = 16;
// 絵は crossOrigin を つけて 読む：スペースは べつの オリジン（raw.githubusercontent.com）から 読むので、つけないと canvas が よごれて（tainted）当たり判定・しゃしんの getImageData が とまる
const loadImg = src => new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
// 1まいを 時間を きって 読む。だめなら もう 1かい。それでも だめなら null（その 絵なしで 開く）
function loadImgT(src, until = Infinity) {
  const once = () => new Promise(res => {
    const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(() => { i.onload = i.onerror = null; i.src = ''; res(null); }, LOADT.img);
    i.onload = () => { clearTimeout(t); res(i); }; i.onerror = () => { clearTimeout(t); res(null); }; i.src = src;
  });
  return (async () => { for (let k = 0; k < LOAD_TRIES && (k === 0 || Date.now() < until); k++) { const el = await once(); if (el) return el; } return null; })();
}
// JSON を 時間を きって 読む。ない（404）ときは すぐ null、とどかない ときは もう 1かい。読めなかった わけは JWHY に のこす（起動の エラーに 出す）
const JWHY = {}; // 'assets/manifest.json' -> { url, why }
const absOf = b => { try { return new URL(b || './', location.href).href; } catch (e) { return String(b); } };
async function getJ(p, base = ROOT) {
  let why = '';
  for (let k = 0; k < LOAD_TRIES; k++) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), LOADT.json);
    try {
      const r = await fetch(base + p, { signal: ac.signal });
      if (r.ok) { try { return await r.json(); } catch (e) { why = e && e.name === 'AbortError' ? 'タイムアウト' : 'JSON に ならない'; continue; } }
      why = String(r.status); if (r.status === 404) break;
    } catch (e) { why = e && e.name === 'AbortError' ? 'タイムアウト' : 'つうしん'; } finally { clearTimeout(t); } // とどかない（CORS も ここ）：もう 1かい
  }
  JWHY[p] = { url: absOf(base) + p, why };
  return null;
}
// いくつかずつ じゅんに ためす（画像 約 300まいを いちどに たのまない）
async function pool(items, par, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(par, items.length) }, async () => { while (i < items.length) await fn(items[i++]); })); }
// 起動を つづけられない とき：わけと ボタンを 出す。保存は しない（「7」）
// lines：わけの くわしい 行（読めなかった ファイルと 理由・読みに いった ところ）。画面の ウィンドウに 出し、console と onLoadError にも わたす
class LoadErr extends Error { constructor(msg, retry, lines, files) { super(msg); this.retry = retry; this.lines = lines || []; this.files = files || []; } }
let booting = true, loadSlow = false;
// 読めなかった ファイルの 行と、読みに いった ところ（root を まちがえた ときに 見て わかる ように 絶対の URL で 出す）
const missLines = ps => [...ps.map(p => `${p}：${(JWHY[p] || {}).why || '?'}`), `よみに いった ところ：${absOf(ROOT)}`];
const missFiles = ps => ps.map(p => JWHY[p] || { url: absOf(ROOT) + p, why: '?' });
function loadFailed(why, label, keepGoing, lines = [], files = []) {
  if (!booting) return; if (!keepGoing) booting = false;
  window.__loadError = keepGoing ? null : why; msgT.textContent = why;
  panel.innerHTML = `<div class="win${lines.length ? ' loadfail' : ''}">${lines.length ? `<ul id="loadWhere">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<button class="btn win" id="loadRetry" type="button">${esc(label)}</button></div>`;
  $('#loadRetry').addEventListener('click', () => location.reload());
  if (keepGoing) return;
  console.error('muse-room:', why, ...lines.map(l => '\n  ' + l), ...files.map(j => `\n  ${j.url} → ${j.why}`));
  if (HOST.onLoadError) try { HOST.onLoadError(why, { lines, root: absOf(ROOT), userRoot: absOf(UROOT), files }); } catch (e) { /* ホストページへの 通知は なくても よい */ }
}
function maskOf(el, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.imageSmoothingEnabled = false; x.drawImage(el, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] > 40 ? 1 : 0;
  return m;
}
// fall：窓の 空の ドットに ふらせる もの（{ kind: 'rain' | 'snow', fr: 0〜3 }）。1ドット＝画像の 2px
function recolor(el, map, fall, post) {
  const c = document.createElement('canvas'); c.width = el.naturalWidth || el.width; c.height = el.naturalHeight || el.height; const x = c.getContext('2d');
  x.drawImage(el, 0, 0); const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
  const pairs = Object.entries(map).map(([f, t]) => [parseInt(f.slice(1), 16), parseInt(t.slice(1), 16)]), skyV = SKYC.map(h => parseInt(h.slice(1), 16));
  for (let i = 0; i < d.length; i += 4) {
    let v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    if (fall && skyV.includes(v)) {
      const px = (i / 4) % c.width, X = px >> 1, Y = ((i / 4 - px) / c.width) >> 1, u = Y - fall.fr * 2;
      if (fall.kind === 'rain' ? ((X * 2 + u) % 9 + 9) % 9 === 0 && ((u + X * 5) % 7 + 7) % 7 < 3 : (((X * 7 + (Y - fall.fr) * 13) % 29) + 29) % 29 === 0) { v = -1; d[i] = d[i + 1] = d[i + 2] = fall.kind === 'rain' ? 228 : 255; if (fall.kind === 'rain') d[i + 2] = 245; }
    }
    if (v >= 0) for (const [f, t] of pairs) if (v === f) { d[i] = t >> 16; d[i + 1] = (t >> 8) & 255; d[i + 2] = t & 255; break; }
  }
  x.putImageData(id, 0, 0); if (post) post(x); return c.toDataURL();
}
function wandFallback() { // MUSE.md 4-1: if toy_wand can't be read, draw a stick and a yellow feather
  const c = document.createElement('canvas'); c.width = 72; c.height = 72; const x = c.getContext('2d');
  x.fillStyle = '#5B3A26'; for (let i = 0; i < 46; i++) x.fillRect(22 + i, 22 + i, 4, 4);
  x.fillStyle = '#F7B23A'; x.fillRect(8, 8, 18, 10); x.fillRect(12, 4, 10, 18);
  return c.toDataURL();
}
async function boot() {
  // 20びょう たっても 開かなければ、わけと「ページを よみなおす」を 出す（よみこみは つづける）
  const slow = setTimeout(() => { if (booting) { loadSlow = true; loadFailed('よみこみに じかんが かかって いるよ', 'ページを よみなおす', true); } }, LOADT.slow);
  const FILES = ['assets/manifest.json', 'data/commands.json', 'data/character_sample.json', 'data/start_room.json', 'data/palette.json', 'data/themes.json', 'data/custom_samples.json', 'data/seasons.json'];
  [M, CMD, CH, START, PAL, THEMES, SAMPLES, SEA] = await Promise.all(FILES.map(p => getJ(p))); // palette・themes・custom_samples・seasons は なくても うごく
  const miss = [[0, M], [1, CMD], [3, START]].filter(([, v]) => !v).map(([i]) => FILES[i]);
  if (miss.length) throw new LoadErr('ひつような ファイルが よめなかったよ', false, missLines(miss), missFiles(miss));
  OFFICIAL = new Set(Object.keys(M)); if (DEBUG) loadTune();
  VER = await getJ('data/version.json'); // 公開用では いまの バージョン（スペースは これを 保存データの space.dataVersion に する）
  // ユーザーが ふやした 家具（user/manifest.json と user/<なまえ>.png）。公式の manifest には まぜて 読むだけで、書きかえない。おなじ なまえは 公式が かつ
  // アバターから 作った 住人：user/character.json（なければ サンプル）。ポーズの 絵は user/manifest.json の kind "character" と user/<なまえ>.png
  const UM = await getJ('user/manifest.json', UROOT), UC = HOST.character || await getJ('user/character.json', UROOT);
  if (UM) for (const [n, m] of Object.entries(UM)) if (!M[n] && m && ['furniture', 'wall', 'wallpaper', 'flooring', 'wear', 'character'].includes(m.kind)) M[n] = { ...m, user: true };
  if (UC && UC.poses && UC.poses.idle && M[UC.poses.idle]) CH = UC;
  else if (UC) console.warn(`muse-room: サンプルの 住人で 開くよ。user/character.json の poses.idle（${UC.poses && UC.poses.idle}）の 絵が user/manifest.json に ない`, absOf(UROOT) + 'user/manifest.json', (JWHY['user/manifest.json'] || {}).why || '');
  else if (window.MUSE_ROOM && !HOST.character) console.warn('muse-room: サンプルの 住人で 開くよ。user/character.json が よめなかった', absOf(UROOT) + 'user/character.json', (JWHY['user/character.json'] || {}).why || '');
  if (!CH) throw new LoadErr('ひつような ファイルが よめなかったよ', false, missLines([FILES[2]]), missFiles([FILES[2]]));
  // 画像：16まいずつ。1まいごとに 時間を きって、とどかない 絵は なしで 開く（当たり判定・写真は 絵の ない ものを とばす）
  const names = Object.keys(M), failed = []; let done = 0;
  const progress = () => { if (!loadSlow) msgT.textContent = `よみこみちゅう… ${done}/${names.length}`; if (HOST.onProgress) try { HOST.onProgress(done, names.length); } catch (e) { /* なくても よい */ } };
  window.__load = { total: names.length, failed };
  progress();
  // フォントは 画像と いっしょに 読みはじめる（画像の あとに まつのは LOADT.font まで。とどかなければ sans-serif の まま 開く。「0-4」の 4）
  const font = new FontFace('Dot', `url(${ROOT}fonts/DotGothic16-Regular.ttf)`); document.fonts.add(font); const fontP = font.load().then(() => { if (!booting) fitAll(); }).catch(() => {}); // まちきれずに 開いた あとで とどいたら、文字の 大きさを あわせなおす
  const until = Date.now() + LOADT.all; // 画像ぜんぶの しめきり：すぎたら のこりは まず 1かいだけ、さらに すぎたら たのまない
  await pool(names, LOAD_PAR, async n => {
    const m = M[n], el = Date.now() > until + LOADT.img ? null : await loadImgT(m.user ? UROOT + 'user/' + n + '.png' : ROOT + 'assets/' + n + '.png', until);
    if (!el) failed.push(n);
    IM[n] = { el, w: m.w, h: m.h, src: el ? el.src : '', mask: el ? maskOf(el, m.w, m.h) : null };
    done++; progress();
  });
  if (failed.length > names.length / 2) throw new LoadErr(`絵が とどかなかったよ（${failed.length}/${names.length}）。つうしんを たしかめてね`, false, [`よみに いった ところ：${absOf(ROOT)}assets/`]);
  if (!IM.toy_wand || !IM.toy_wand.el) { const s = wandFallback(); const el = await loadImg(s); IM.toy_wand = { el, w: 36, h: 36, src: s, mask: maskOf(el, 36, 36) }; }
  await Promise.race([fontP, new Promise(r => setTimeout(r, LOADT.font))]);
  load();
  clearTimeout(slow); panel.innerHTML = '';
  // スペース（MUSE_ROOM が ある）：本体の バージョンを 保存データに かく（せっていの「バージョン」・アップデートの くらべに つかう）
  if (window.MUSE_ROOM && VER && VER.version && S.space.dataVersion !== VER.version) { S.space.dataVersion = VER.version; S.space.builtFrom = 'engine'; S.space.baseUrl = ROOT; save(); }
  start(); booting = false; window.__loadError = null; // start() が とちゅうで エラーに なっても、わけと ボタンを 出せる ように さいごに おろす
}

// ---------- save ----------
const KEY_CUR = 'muse-room/current';
let S;
const rid = () => 'room_' + Array.from(crypto.getRandomValues(new Uint8Array(12)), v => 'abcdefghijkmnpqrstuvwxyz23456789'[v % 32]).join('');
const dayKey = () => { const d = new Date(now() - 4 * 3600e3); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function fresh() {
  return {
    schemaVersion: 1, roomId: rid(), createdAt: new Date().toISOString(), savedAt: now(), setupDone: false,
    space: { name: '', builtFrom: 'proto', dataVersion: 'proto', mods: [], inbox: [] },
    resident: { name: 'マヌ', avatar: { source: 'sample', name: 'マヌ', description: '見本のマヌルネコ', fingerprint: 'sample', palette: SAMPLE_AV()[0] ? SAMPLE_AV()[0].palette : undefined }, variant: 'normal',
      a: 3.5, b: 3.5, needs: { ...START.resident.needs }, affection: { level: 1, points: 0 }, treatsToday: { date: dayKey(), count: 0 }, petsToday: { date: dayKey(), count: 0 } },
    room: { ...START.room },
    furniture: START.furniture.map((f, i) => ({ id: 'f' + i, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' })),
    treats: [], bowl: 'empty', goals: { pet: false, treat: false, edit: false, done: false }, custom: [], theme: null, wear: { owned: [], on: {} }, settings: { sound: false, bgm: false }, diary: {}, guests: [], friends: [], blocked: [], found: [], errand: null,
    wallet: { coins: CMD.coins.start, dailyDate: '', photoDate: '', lastDrop: now(), pend: 0 }, drops: [],
  };
}
function load() {
  // 保存データが 読めない（storage が エラー）ときは、あたらしい へやを 作らない。作ると muse-room/current を 上書きして もとの へやに もどれなく なる（「7」）
  let id = null, raw = null;
  try { id = store.get(KEY_CUR); raw = id ? store.get(`muse-room/${id}/v1`) : null; } catch (e) { if (OWN_STORE) throw new LoadErr('ほぞんデータが よめなかったよ。へやは そのまま のこって いるよ', true); id = raw = null; }
  if (raw) { try { S = JSON.parse(raw); } catch (e) { S = null; } }
  if (S && typeof S === 'object' && S.schemaVersion > 1) throw new LoadErr('あたらしい バージョンの ほぞんデータだよ。スペースを さいしんに してね', false); // 古い 本体で 上書きしない
  // こわれた データ（JSON で ない・schemaVersion が 1 で ない）は broken-<時刻> に のこしてから はじめる。のこせなければ はじめない（上書きしない）
  if (raw && !(S && typeof S === 'object' && S.schemaVersion === 1)) { S = null; try { store.set(`muse-room/${id}/broken-${now()}`, raw); } catch (e) { if (OWN_STORE) throw new LoadErr('ほぞんデータが こわれて いて、のこす ことも できなかったよ', true); } }
  let isNew = false; if (!S || S.schemaVersion !== 1) { S = fresh(); isNew = true; }
  // オーダー家具を 読みこむ（ルールに あわない ものと、ない 家具を 置いている ものは すてる）
  if (!Array.isArray(S.custom)) S.custom = [];
  S.custom = S.custom.filter(r => { const c = checkRecipe(r); if (c.ok && !OFFICIAL.has(c.recipe.name)) { try { registerCustom(c.recipe); } catch (e) { for (const n of [c.recipe.name, c.recipe.name + '_off']) { delete M[n]; delete IM[n]; } } return true; } return false; }); // 絵に できない レシピも すてない（その 家具は parked に よける）
  // いまの 家具リストに ない もの（けされた 公式家具・とどかなかった 家具）は すてずに parked に よけておく。もどってきたら へやに もどす
  if (!Array.isArray(S.parked)) S.parked = [];
  S.parked.push(...S.furniture.filter(f => !M[f.name])); S.furniture = S.furniture.filter(f => M[f.name]);
  S.parked = S.parked.filter(f => { if ((f.room !== undefined && f.room !== S.here) || !M[f.name] || !(isWall(f) ? gridWall(f, S.furniture, isYard()) : fits(f, null))) return true; delete f.room; S.furniture.push(f); return false; });
  if (isNew) setupRoom();
  // あとから ふえた ところ（ない 保存データは ここで たす。しらない キーは そのまま のこす）
  if (!S.space) S.space = { name: '', builtFrom: 'proto', dataVersion: 'proto', mods: [] }; cleanInbox();
  if (!S.wear) S.wear = { owned: [], on: {} }; if (!S.settings) S.settings = { sound: false, bgm: false }; if (!S.diary) S.diary = {}; if (!S.guests) S.guests = []; if (!Array.isArray(S.friends)) S.friends = S.guests.map(g => ({ ...g, since: g.date, pts: 1 })); if (!Array.isArray(S.blocked)) S.blocked = []; if (S.goals === undefined) S.goals = { done: true }; if (!Array.isArray(S.found)) S.found = []; if (S.errand === undefined) S.errand = null;
  const R = S.resident; if (R.treatsToday.date !== dayKey()) R.treatsToday = { date: dayKey(), count: 0 };
  // time passed while closed (max 12h)
  const away = Math.max(0, (now() - (S.savedAt || now())) / 60000), min = Math.min(12 * 60, away), sl0 = R.needs.sleepy, was = R.sleeping;
  passClosed(min);
  awayInfo = { min: away, slept: was || R.sleeping || R.needs.sleepy < sl0 ? Math.round(Math.max(0, sl0 - R.needs.sleepy) / 5) : 0, pend: 0, lastDay: S.lastDay || dayKey() };
  S.treats = S.treats.filter(t => t.until > now());
  if (!S.wallet) S.wallet = { coins: CMD.coins.start, dailyDate: '', photoDate: '', lastDrop: now() }; // saves from before coins
  if (!S.drops) S.drops = [];
  // かべがみ・床・窓・ドアが なかった ころの 保存データ：はじめの かべがみ・床に して、はじめの 窓とドアを つける
  if (!S.room) { S.room = { ...START.room }; START.furniture.filter(f => M[f.name].window || M[f.name].door).forEach((f, i) => S.furniture.push({ id: 'fx' + i, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' })); }
  // アバターの いろが なかった ころの 保存データ：いろは おぼえるが、みためは かえない（へやタブで「アバターの いろ」に できる）
  // かべがみ・床が リストに ない ときは いつもの ものを 見せて、なまえは room.parked に とっておく（もどったら もどす）
  ensureRooms(); ensureOrder(); fixLook(S.room, isYard()); loadRooms(); S.rooms.forEach((r, i) => gridRoomWalls(i === S.here ? S.furniture : r.furniture || [], isYard(i), i));
  if (R.roomNo === undefined) R.roomNo = S.here;
  // 開いた ときは 住人の いる へやを 見せる（おつかいちゅうは さいごに 見た へや。「4」の 01）
  if (R.roomNo !== S.here && S.rooms[R.roomNo] && !(S.errand && S.errand.until)) { syncRoom(); S.here = R.roomNo; const r = S.rooms[S.here]; S.room = r.room; S.furniture = r.furniture; S.drops = r.drops || (r.drops = []); S.treats = r.treats || (r.treats = []); }
  if (S.room.palette === undefined) { const pl = paletteOf(S.resident.avatar) || (S.resident.avatar.source === 'sample' && SAMPLE_AV()[0] ? paletteOf(SAMPLE_AV()[0]) : null); S.room.palette = pl; S.room.tint = false; }
  // へやに コインが おちていた ころの 保存データ：おちていた かずを 住人が もっている ことに する
  if (W().pend === undefined) { let c = 0; S.rooms.forEach(r => { c += (r.drops || []).length; if (r.drops) r.drops.length = 0; }); S.drops.length = 0; W().pend = Math.min(CMD.coins.drop.max, c); }
  gatherCoins(); awayInfo.pend = W().pend; S.lastDay = dayKey();
  if (R.affection.level >= unlockLv()) openRooms();
  save();
}
let awayInfo = { min: 0 };
let saveOff = false; // reset() の あとは 保存しない（とじるときの 保存で 消したデータが もどらない ように）
function save() {
  if (saveOff) return; syncRoom();
  S.savedAt = now(); S.space.name = spaceName();
  try { store.set(`muse-room/${S.roomId}/v1`, JSON.stringify(S)); store.set(KEY_CUR, S.roomId); } catch (e) { /* private mode: keep going without saving */ }
}
const spaceName = () => `${S.resident.avatar.name || S.resident.name}の部屋`;

// ---------- time ----------
let bandOverride = null; // デバッグ画面で じかんたいを きめる
const band = () => { if (bandOverride) return bandOverride; const h = new Date().getHours(); return h >= 5 && h < 10 ? 'あさ' : h >= 10 && h < 16 ? 'ひる' : h >= 16 && h < 19 ? 'ゆうがた' : 'よる'; };
const SKY = { あさ: ['#F4B98F', '#F8CBA6', '#FBE0C6'], ゆうがた: ['#E9875A', '#F0A57A', '#F6C59D'], よる: ['#26305A', '#2E3A6A', '#3E4C80'] };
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
// manifest の tint { 画像の 色: [スロット, もとの 色, 倍率] } → { 画像の 色: あたらしい 色 }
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
let clockOverride = null; // テスト・デバッグ用の 時刻（Date）
// 時計の 針（MUSE.md 1-6 clock）：いまの 時・分を ドットの 線で かく。ふん（分）が かわったら かきなおす
// 左右反転して 置く ときは 角度を はんたいに して かく（反転すると ただしい 向きに なる）
function clockAngles(d = clockOverride || new Date()) { const m = d.getMinutes(), h = d.getHours() % 12 + m / 60; return { key: d.getHours() * 60 + m, hour: h / 12, min: m / 60 }; }
function clockHands(n, flip, t) {
  const C = M[n].clock, cx = Math.round(C.c[0]), cy = Math.round(C.c[1]), out = [];
  const hand = (turn, len) => {
    const a = (flip ? -1 : 1) * turn * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    let x0 = cx, y0 = cy; const x1 = Math.round(C.c[0] + len * (s * C.u[0] + c * C.v[0])), y1 = Math.round(C.c[1] + len * (s * C.u[1] + c * C.v[1]));
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let i = 0; i < 99; i++) { out.push([x0, y0]); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  };
  hand(t.min, C.min); hand(t.hour, C.hour);
  return out;
}
function srcOf(n, b = band(), flip = false) {
  const I = IM[n]; if (!I || !I.el) return I ? I.src : '';
  const wx = M[n].window ? weather() : null, wsky = wx && wx.sky ? wx.sky[b === 'よる' ? 'night' : 'day'] : null;
  const sky = M[n].window && (b !== 'ひる' || wsky), tp = M[n].tint ? curTint() : null, fall = wx && wx.fall ? { kind: wx.fall, fr: Math.floor(clock * 4) % 4 } : null;
  const ck = M[n].clock ? clockAngles() : null;
  if (!sky && !tp && !fall && !ck) return I.src;
  const k = n + '|' + (sky ? b + (wx ? wx.id : '') : '') + '|' + (tp ? tp.key : '') + '|' + (fall ? fall.kind + fall.fr : '') + '|' + (ck ? ck.key + (flip ? 'r' : '') : '');
  if (!srcCache[k]) {
    if (ck) for (const c of Object.keys(srcCache)) if (c.startsWith(n + '|') && !c.endsWith('|' + ck.key) && !c.endsWith('|' + ck.key + 'r')) delete srcCache[c]; // ふるい 時刻は すてる
    const map = tp ? tintMap(n, tp) : {}; if (sky) SKYC.forEach((c, i) => { map[c] = (wsky || SKY[b])[i]; });
    srcCache[k] = recolor(I.el, map, fall, ck && (x => { x.fillStyle = M[n].clock.color; for (const [px, py] of clockHands(n, flip, ck)) x.fillRect(px * 2, py * 2, 2, 2); }));
  }
  return srcCache[k];
}

// ---------- オーダー家具（MUSE.md 1-8）：レシピを proto/pixel.js で ドット絵に する ----------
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
  for (const n of [r.name, r.name + '_off']) { delete dotsMemo[n]; delete maskMemo['g|' + n]; delete maskMemo['l|' + n]; } lightMemo.k = null;
}
function unregisterCustom(n) { delete M[n]; delete IM[n]; delete M[n + '_off']; delete IM[n + '_off']; }
// Muse が レシピを とどける API。ルールに あえば S.custom に 入れて カタログの「オーダー」に ならべる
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
    if (!M[f.name] && f.name.startsWith('my_')) { const r = sampleRecipe(f.name); if (r) receiveFurniture(r); } // しさくばん：Muse の かわりに サンプルの レシピを とどける
    const m = M[f.name]; if (!m || !['furniture', 'wall'].includes(m.kind)) { dropped.push(f.name); continue; }
    const g = { id: 'g' + out.length, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' }, wall = m.kind === 'wall';
    if (wall) { const [z0, z1] = m.mount || [30, 60]; g.z = clamp(g.z, z0, z1); }
    const nWall = out.filter(isWall).length;
    if ((wall ? nWall >= rule.max_wall : out.length - nWall >= rule.max_furniture) || !(wall ? (onGrid(g) && fits(g, null, out)) || gridWall(g, out, false) : fits(g, null, out))) { dropped.push(f.name); continue; }
    out.push(g);
  }
  const build = CH.build, has = k => k === 'eat' ? out.some(f => f.name === rule.required.eat) : k === 'play' ? out.some(f => f.name === (typeof rule.required.play === 'string' ? rule.required.play : rule.required.play[build] || rule.required.play.creature)) : out.some(f => { const u = (M[f.name].use || {})[k]; return u && (u === 'any' || u === build); });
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
function addAff(p) { const a = R().affection, lv0 = a.level; a.points += p; a.level = Math.min(AFF_MAX(), 1 + Math.floor(a.points / AFF_STEP())); if (a.level > lv0 && typeof levelUp === 'function' && S.setupDone) levelUp(a.level); }
const AFF_STEP = () => (CMD.affection && CMD.affection.per_level) || 50, AFF_MAX = () => (CMD.affection && CMD.affection.max) || Infinity; // なつきは 上限なし（levels は Lv. ごとに できる こと）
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
function earn(v, why) { if (!v) return; W().coins += v; sfx('coin'); if (why) say(`${why} コイン +${v}`); renderTop(); save(); }
function pay(v) { if (W().coins < v) return false; W().coins -= v; renderTop(); return true; }
const short = v => `コインが たりないよ（あと ${v - W().coins}）`;
function dailyBonus() { // そのひ はじめて ひらいたとき（4:00 で かわる）
  if (W().dailyDate === dayKey()) return; W().dailyDate = dayKey(); earn(CMD.coins.daily.amount, 'きょうの おこづかい！');
}
// コインは へやに おかない。1じかんに 1かい ぶん（amount）住人が あつめて もつ（max かい ぶん まで。とじている あいだも たまる）。
// もっている あいだは 頭の 上に bubble_coin。てまえに もって きて、タップで まとめて わたす
function gatherCoins() {
  const D = CMD.coins.drop, every = D.every_min * 60000;
  let n = Math.floor((now() - W().lastDrop) / every); if (n <= 0) return;
  W().lastDrop += n * every; const p0 = W().pend || 0; W().pend = Math.min(D.max, p0 + n);
  if (W().pend > p0) res.brought = false;
}
const holdCoins = () => (W().pend || 0) > 0 && here() && !outNow() && res.pose !== 'sleep' && !R().sleeping;
function takeCoins() {
  const v = W().pend * CMD.coins.drop.amount; W().pend = 0; res.brought = false;
  const [x, y] = P(res.a, res.b, 30); fx('fx_sparkle', x - 4, y - 12, .8);
  res.pose = 'happy'; res.wait = 1.5; res.path = []; res.job = null; bubble('bubble_heart', 1.5);
  earn(v, `${nm()}が コインを くれた！`);
}

// ---------- room model ----------
const footOf = f => { const m = M[f.name], [fa, fb] = m.foot; return f.dir === 'left' ? [fb, fa] : [fa, fb]; };
const isWall = f => M[f.name].kind === 'wall';
// 家具は 0.5マス ごと に おける。マスを ふさぐ のは 家具が すこしでも かかる マス（tilesOf）
// 壁の マス目：よこは 0.5マス ごと（壁かけは はばを 切りあげた マス数の まんなかに おく）、たては 4ドット ごと（mount の はんいの なか）
const STEP = .5, WALL_ROW = 4;
const snap = v => Math.round(v / STEP) * STEP;
const tilesOf = f => { const [fa, fb] = footOf(f), a0 = Math.floor(f.a + 1e-6), b0 = Math.floor(f.b + 1e-6); return [a0, Math.ceil(f.a + fa - 1e-6), b0, Math.ceil(f.b + fb - 1e-6)]; };
const wallCols = m => Math.max(1, Math.ceil(m.foot[0] - 1e-6));
const wallOff = m => Math.round((wallCols(m) - m.foot[0]) / 2 * 100) / 100;
function wallZ(m, z) { const [z0, z1] = m.mount || [30, 60]; if (z0 === z1) return z0; const lo = Math.ceil(z0 / WALL_ROW) * WALL_ROW, hi = Math.floor(z1 / WALL_ROW) * WALL_ROW; return lo > hi ? clamp(Math.round(z), z0, z1) : clamp(Math.round(z / WALL_ROW) * WALL_ROW, lo, hi); }
function wallAt(f, col) { const p = Math.round((col + wallOff(M[f.name])) * 100) / 100; if (f.dir === 'left') { f.a = 0; f.b = p; } else { f.a = p; f.b = 0; } }
const wallCol = f => snap((f.dir === 'left' ? f.b : f.a) - wallOff(M[f.name]));
const onGrid = f => { const m = M[f.name], p = f.dir === 'left' ? f.b : f.a; return Math.abs(p - (wallCol(f) + wallOff(m))) < .005 && (f.z || 0) === wallZ(m, f.z || 0); };
// マス目に ない 壁かけ（0.1 きざみの ころの 保存データ）を いちばん ちかい あいている マス目へ。おなじ 壁 → 反対の 壁の じゅん。どこにも なければ false
function gridWall(f, list, yard) {
  const m = M[f.name], n = wallCols(m), L0 = f.dir === 'left', c0 = snap((L0 ? f.b : f.a) - wallOff(m)), tries = [];
  f.z = wallZ(m, f.z || 0);
  for (const L of yard ? [false] : [L0, !L0]) for (let c = 0; c + n <= 8; c += STEP) tries.push([L, c, (L !== L0) * 100 + Math.abs(c - c0)]);
  tries.sort((x, y) => x[2] - y[2]);
  for (const [L, c] of tries) { f.dir = L ? 'left' : 'right'; wallAt(f, c); if (fits(f, null, list, yard)) return true; }
  return false;
}
function gridRoomWalls(list, yard, i) { // へやの 壁かけを マス目に。おけない ものは すてずに parked へ
  const keep = list.filter(f => !isWall(f));
  for (const f of list.filter(isWall)) { if ((onGrid(f) && fits(f, null, keep, yard)) || gridWall(f, keep, yard)) keep.push(f); else S.parked.push({ ...f, room: i }); }
  const ok = list.filter(f => keep.includes(f)); list.splice(0, list.length, ...ok);
}
const under = f => !!M[f.name].under;
function blockedSet(ignore) {
  const s = new Set();
  for (const f of S.furniture) { if (f === ignore || isWall(f) || under(f)) continue; const [a0, a1, b0, b1] = tilesOf(f); for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) s.add(i + ',' + j); }
  return s;
}
function fits(f, ignore, list = S.furniture, yard = list === S.furniture && isYard()) {
  const [fa, fb] = footOf(f);
  if (isWall(f)) { // 右奥の壁（dir right・b＝0）は a に そって、左奥の壁（dir left・a＝0）は b に そって ならぶ。そとは 右奥（家の そとかべ）だけ。壁の マス目（よこ 1マス・たて 8ドット）に あわせる
    const L = f.dir === 'left', m = M[f.name], c = wallCol(f), n = wallCols(m);
    if ((L && yard) || (L ? f.a : f.b) !== 0 || !onGrid(f) || c < 0 || c + n > 8) return false;
    return !list.some(o => o !== ignore && o !== f && isWall(o) && (o.dir === 'left') === L && c < wallCol(o) + wallCols(M[o.name]) && wallCol(o) < c + n && f.z < (o.z || 0) + M[o.name].H && (o.z || 0) < f.z + m.H);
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
// ---------- あかり（MUSE.md 6-2）：ランプの 光だまり・窓の 日なた・時間帯の 暗さ ----------
// 床と 壁の 1ドット ずつ、その 点が 部屋の どこ（床 a,b／壁 a or b,z）かを もとめて、光の 強さを 3だん＋ふち に まとめる。
// 光は screen 合成の いろで かさね（床は 家具の 下、壁は 壁かけの 下）、暗さは 一番 上に multiply 合成で かさねる（ふきだし・こうかより 下）
const LT = () => Object.assign({ steps: [.12, .4, .7], strength: [0, .14, .26, .4], undark: [0, .3, .55, .8], wall: { reach: .7, tall: .5, top: 1 }, colors: { lamp: '#FFC874', fire: '#FF9A50', xmas: '#FFD890' }, dark: { あさ: '#F8F4EE', ゆうがた: '#ECD6C8', よる: '#A4ACD8' }, glow: { r: 2, h: .6, color: 'lamp' }, sun: { あさ: { color: '#FFF2CC', k: .06, s: -.03 }, ひる: { color: '#FFEFA0', k: .035, s: 0 }, ゆうがた: { color: '#FFAA5A', k: .065, s: .035 }, strength: .55 } }, CMD.light || {});
const ZU = Math.hypot(16, 8); // 高さ（ドット）を マスに なおす 数
const curRoom = () => S.rooms && S.rooms[S.here];
const lampsOn = () => band() !== 'ひる' && !(curRoom() && curRoom().lightsOff); // 住人が ねる まえに けした へやは くらい（「5-10」の 10）
const lamps = () => lampsOn() ? S.furniture.filter(f => M[f.name].light) : [];
const darkColor = () => { const c = LT().dark[band()], w = (weather() || {}).brightness || 1; return c || w < 1 ? hx2(c || '#FFFFFF').map(v => v / 255 * w) : null; };
function dotsOf(n) { // 画像を 1ドット＝1点で 読む（2×2 の かたまりの 左上）
  if (dotsMemo[n]) return dotsMemo[n]; const I = IM[n], m = M[n]; if (!I || !I.el) return null;
  const c = document.createElement('canvas'); c.width = m.w; c.height = m.h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(I.el, 0, 0, m.w, m.h);
  return (dotsMemo[n] = x.getImageData(0, 0, m.w, m.h).data);
}
function glassOf(n) { // 窓の ガラス（空の 3色の ドット）
  const k = 'g|' + n; if (maskMemo[k]) return maskMemo[k]; const d = dotsOf(n); if (!d) return null; const sky = new Set(SKYC), m = new Uint8Array(M[n].w * M[n].h);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 128 && sky.has(toHex([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]])) ? 1 : 0; return (maskMemo[k] = m);
}
function glintOf(n) { // 窓の ガラスの ひかり（GLINT の ドット）
  const k = 't|' + n; if (maskMemo[k]) return maskMemo[k]; const d = dotsOf(n); if (!d) return null; const m = new Uint8Array(M[n].w * M[n].h), g = GLINT.toUpperCase(); let any = 0;
  for (let i = 0; i < m.length; i++) if (d[i * 4 + 3] > 128 && toHex([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) === g) { m[i] = 1; any = 1; } return (maskMemo[k] = any ? m : null);
}
function litOf(n) { // 光って いる ドット：明かりが ついた 絵と 消えた 絵で ちがう ところ
  const k = 'l|' + n; if (maskMemo[k]) return maskMemo[k]; const on = dotsOf(n), off = M[n].states && M[n].states.off && dotsOf(M[n].states.off.image); if (!on) return null; const m = new Uint8Array(M[n].w * M[n].h);
  for (let i = 0; i < m.length; i++) { const j = i * 4; m[i] = on[j + 3] > 128 && (!off || off[j + 3] <= 128 || on[j] !== off[j] || on[j + 1] !== off[j + 1] || on[j + 2] !== off[j + 2]) ? 1 : 0; } return (maskMemo[k] = m);
}
// 画面の ドット (x, y) が 部屋の どこか：床 { t:'f', a, b }、壁 { t:'w', a, b, z }（左奥は a＝0、右奥は b＝0）
function surfAt(x, y, yard) {
  const X = x + .5, Y = y + .5, u = (X - 129) / 16, v = (Y - 81) / 8, a = (u + v) / 2, b = (v - u) / 2;
  if (a >= 0 && b >= 0 && a <= 8 && b <= 8) return { t: 'f', a, b, z: 0 };
  if (X < 129) { if (yard) return null; const q = (129 - X) / 16, z = 81 + q * 8 - Y; return q <= 8 && z >= 0 && z <= 80 ? { t: 'w', a: 0, b: q, z } : null; }
  const q = (X - 129) / 16, z = 81 + q * 8 - Y; return q <= 8 && z >= 0 && z <= 80 ? { t: 'w', a: q, b: 0, z } : null;
}
// 明かりの もと：床の 家具は 足もとの まんなか、壁かけは 壁の 0.2 マス 手前。高さ h（ドット）は manifest の glow.h
function lightSrcs() {
  const L = LT();
  return lamps().map(f => {
    const m = M[f.name], g = Object.assign({}, L.glow, { h: (m.H || 0) * L.glow.h }, m.glow || {}); let a, b, h;
    if (isWall(f)) { const left = f.dir === 'left', w = m.foot[0], p = left ? f.b : f.a; a = left ? .2 : p + w / 2; b = left ? p + w / 2 : .2; h = (f.z || 0) + g.h; }
    else { const [fa, fb] = footOf(f); a = f.a + fa / 2; b = f.b + fb / 2; h = g.h; }
    return { a, b, h, r: g.r, color: hx2(L.colors[g.color] || L.colors.lamp).map(v => v / 255), f };
  });
}
// 光の 強さ（0〜1）→ だん（0：なし、1〜3。ふち は いちまつ の 1）
const stepOf = (I, x, y, top = 3, edge = true) => { const s = LT().steps; return Math.min(top, I > s[2] ? 3 : I > s[1] ? 2 : I > s[0] ? 1 : edge && I > 0 && (x + y) % 2 === 0 ? 1 : 0); };
// 窓の 日なた：床の 点から 窓へ 光を さかのぼり、ガラスに あたれば 日なた（窓の 形・さんの かげが そのまま うつる）
function sunGlass(yard, bd = band(), any) {
  const sp = LT().sun[bd]; if (yard || !sp || (!any && (weather() || {}).sun === false)) return null;
  const wins = S.furniture.filter(f => M[f.name].window); if (!wins.length) return null;
  const G = { L: new Uint8Array(258 * 216), R: new Uint8Array(258 * 216) };
  for (const f of wins) { const m = M[f.name], gm = glassOf(f.name), d = placeImg(f.name, f, { foot: footOf(f) }), fl = f.dir === 'left', T = fl ? G.L : G.R; if (!gm) continue;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (gm[j * m.w + i]) { const x = d.x + (fl ? m.w - 1 - i : i), y = d.y + j; if (x >= 0 && x < 258 && y >= 0 && y < 216) T[y * 258 + x] = 1; } }
  return { sp, G, first: wins[0] };
}
function sunHit(sg, a, b, only) { // 床 (a, b) に 日が さすか（only：その 窓だけ）
  const { sp, G } = sg, hit = (left) => { const z = (left ? a : b) / sp.k; if (z < 0 || z > 80) return false; const q = (left ? b : a) - z * sp.s, [x, y] = left ? P(0, q, z) : P(q, 0, z), X = Math.floor(x), Y = Math.floor(y);
    if (X < 0 || X >= 258 || Y < 0 || Y >= 216 || !(left ? G.L : G.R)[Y * 258 + X]) return false; if (!only) return true; const d = placeImg(only.name, only, { foot: footOf(only) }); return (only.dir === 'left') === left && X >= d.x && X < d.x + M[only.name].w && Y >= d.y && Y < d.y + M[only.name].h; };
  return hit(false) || hit(true);
}
function lightKey() {
  const yard = isYard(), rm = S.room || START.room, wx = weather() || {};
  return [band(), lampsOn(), wx.id, wx.sun, wx.brightness, yard, rm.base, rm.flooring, rm.wallpaper, ...S.furniture.filter(f => M[f.name].light || M[f.name].window).map(f => [f.name, f.a, f.b, f.z, f.dir].join(':'))].join('|');
}
// lightLayers()：{ floor, wall, dark }（どれも 258×216 の 絵の dataURL か null）と、たしかめ用の かず
function lightLayers() {
  const key = lightKey(); if (lightMemo.k === key) return lightMemo.v;
  const L = LT(), yard = isYard(), srcs = lightSrcs(), sg = sunGlass(yard), D = darkColor(), W = 258, H = 216;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H); return { c, x, im, n: 0 }; };
  const Fl = mk(), Wl = mk(), Dk = D ? mk() : null, rm = S.room || START.room, sil = [rm.base && M[rm.base] ? rm.base : 'room_8x8', rm.flooring, rm.wallpaper].map(n => IM[n] && IM[n].mask).filter(Boolean);
  const sunC = sg ? hx2(sg.sp.color).map(v => v / 255 * L.sun.strength) : null; let sunN = 0;
  // 光って いる ドット（ランプの かさ・火）は 暗く しない
  const holes = new Uint8Array(W * H);
  if (D) for (const s of srcs) { const n = s.f.name, m = M[n], lm = litOf(n), d = placeImg(n, s.f, { foot: footOf(s.f) }), fl = s.f.dir === 'left'; if (!lm) continue;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (lm[j * m.w + i]) { const x = d.x + (fl ? m.w - 1 - i : i), y = d.y + j; if (x >= 0 && x < W && y >= 0 && y < H) holes[y * W + x] = 1; } }
  // 窓の ガラスは そとの けしき なので 暗く しない（「6-1」）
  if (D && !yard) for (const f of S.furniture.filter(f => M[f.name].window)) { const n = f.name, m = M[n], gm = glassOf(n), lm = glintOf(n), d = placeImg(n, f, { foot: footOf(f) }), fl = f.dir === 'left'; if (!gm) continue;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (gm[j * m.w + i] || (lm && lm[j * m.w + i])) { const x = d.x + (fl ? m.w - 1 - i : i), y = d.y + j; if (x >= 0 && x < W && y >= 0 && y < H) holes[y * W + x] = 1; } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, s = surfAt(x, y, yard); let lv = 0, col = null;
    if (s) for (const q of srcs) { const fl = s.t === 'f', d = fl ? Math.hypot(s.a - q.a, s.b - q.b) : Math.hypot(s.a - q.a, s.b - q.b, (s.z - q.h) / ZU * L.wall.tall) / L.wall.reach, st = fl ? stepOf(1 - d / q.r, x, y) : stepOf(1 - d / q.r, x, y, L.wall.top, false); if (st > lv) { lv = st; col = q.color; } }
    let c = lv ? col.map(v => v * L.strength[lv]) : null;
    if (s && s.t === 'f' && sg && sunHit(sg, s.a, s.b)) { c = c ? c.map((v, i) => 1 - (1 - v) * (1 - sunC[i])) : sunC; sunN++; }
    if (c) { const T = s.t === 'f' ? Fl : Wl, p = o * 4; T.im.data[p] = c[0] * 255; T.im.data[p + 1] = c[1] * 255; T.im.data[p + 2] = c[2] * 255; T.im.data[p + 3] = 255; T.n++; }
    if (Dk && sil.some(m => m[o])) { const u = holes[o] ? 1 : L.undark[lv], p = o * 4; Dk.im.data[p] = (D[0] + (1 - D[0]) * u) * 255; Dk.im.data[p + 1] = (D[1] + (1 - D[1]) * u) * 255; Dk.im.data[p + 2] = (D[2] + (1 - D[2]) * u) * 255; Dk.im.data[p + 3] = 255; }
  }
  const out = T => { if (!T || !T.n && T !== Dk) return null; T.x.putImageData(T.im, 0, 0); return T.c.toDataURL(); };
  lightMemo.k = key; return (lightMemo.v = { floor: out(Fl), wall: out(Wl), dark: Dk ? out(Dk) : null, n: { floor: Fl.n, wall: Wl.n, sun: sunN, holes: holes.reduce((p, v) => p + v, 0) } });
}
const lampGlow = () => lightLayers().n; // たしかめ用
// 日なたの ばしょ（住人が くつろぐ・はちうえ）：いちばん はじめの 窓の 日なたが いちばん 多く かかる 2×1 マス（壁に そった 向き）
const SUN_OFF = { あさ: [-2, 0], ひる: [-1, 0], ゆうがた: [0, 1] };
const sunMemo = {};
const sunlight = (bd = band(), any) => {
  const yard = isYard(), sg = sunGlass(yard, bd, any); if (!sg) return null; const w = sg.first, L = w.dir === 'left';
  const k = [bd, w.name, w.a, w.b, w.z, w.dir].join(':'); if (sunMemo[k] !== undefined) return sunMemo[k] && { ...sunMemo[k] };
  let best = null, bv = 0;
  for (let p = 0; p <= 6; p++) for (let q = 0; q <= 7; q++) { let v = 0; const [a0, b0] = L ? [q, p] : [p, q], [fa, fb] = L ? [1, 2] : [2, 1];
    for (let i = 0; i < fa * 4; i++) for (let j = 0; j < fb * 4; j++) if (sunHit(sg, a0 + (i + .5) / 4, b0 + (j + .5) / 4, w)) v++;
    if (v > bv) { bv = v; best = [a0, b0]; } }
  let r;
  if (best && bv >= 4) r = { id: 'sun', name: 'sunlight_2x1', a: best[0], b: best[1], z: 0, dir: L ? 'left' : 'right' };
  else { const o = SUN_OFF[bd] || [0, 0], c = Math.floor((L ? w.b : w.a) + M[w.name].foot[0] / 2), along = clamp(c + o[0], 0, 6); r = L ? { id: 'sun', name: 'sunlight_2x1', a: o[1], b: along, z: 0, dir: 'left' } : { id: 'sun', name: 'sunlight_2x1', a: along, b: o[1], z: 0, dir: 'right' }; }
  sunMemo[k] = r; return { ...r };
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
const SUB = { eat: ['sit', 'idle'], ready_1: ['sit'], ready_2: ['idle'], pounce: ['jump', 'walk_1'], jump: ['pounce', 'walk_1'], run_1: ['walk_1'], run_2: ['walk_2'], catch: ['happy', 'idle'] }; // MUSE.md 1-4
// あしの はこびの 絵：はやい とき（gait 1.25 いじょう）は はしる 絵を 1秒に 6まい、ふつうは あるく 絵を 1秒に 4まい
const stepPose = (t, fast) => fast ? (Math.floor(t * 6) % 2 ? 'run_2' : 'run_1') : (Math.floor(t * 4) % 2 ? 'walk_2' : 'walk_1');
// ポーズの くらべかた（「1-4」）：idle と くらべて 不透明な ドットの 数と 絵の ある 範囲の 長い辺。体の 形が 大きく かわる ポーズ（とぶ・はしる・かまえる）は はんいが ひろい。
// はんいに 入らない ポーズは つかわず 代わり（SUB）で 動かす。window.checkPoses() で 実測を 見られる（ビルドの 報告に のせる）
const POSE_WIDE = ['jump', 'pounce', 'run_1', 'run_2', 'ready_1', 'ready_2'];
const poseRange = p => POSE_WIDE.includes(p) ? { dots: [55, 160], long: [70, 170] } : { dots: [70, 140], long: [70, 150] };
function poseMeasure(n) {
  const m = M[n], d = m && dotsOf(n); if (!d) return null; let c = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (d[(y * m.w + x) * 4 + 3] > 128) { c++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { dots: c, long: c ? Math.max(x1 - x0 + 1, y1 - y0 + 1) : 0, w: m.w, h: m.h, anchor: (m.anchor || []).join(',') };
}
let poseMemo = null;
function checkPoses() {
  const id = CH.poses.idle, I = poseMeasure(id), out = []; if (!I || !I.dots) return out;
  for (const [p, n] of Object.entries(CH.poses)) { if (typeof n !== 'string' || p === 'idle') continue; const q = poseMeasure(n); if (!q) { out.push({ pose: p, image: n, ok: false, why: 'よめない' }); continue; }
    const r = poseRange(p), dp = Math.round(q.dots / I.dots * 100), lp = Math.round(q.long / I.long * 100), why = [];
    if (q.w !== I.w || q.h !== I.h || q.anchor !== I.anchor) why.push(`大きさ・anchor が idle と ちがう（${q.w}×${q.h}・${q.anchor}）`);
    if (dp < r.dots[0]) why.push(`ドットが すくない ${dp}%`); if (dp > r.dots[1]) why.push(`ドットが おおい ${dp}%`);
    if (lp < r.long[0]) why.push(`長い辺が みじかい ${lp}%`); if (lp > r.long[1]) why.push(`長い辺が ながい ${lp}%`);
    out.push({ pose: p, image: n, dots: dp, long: lp, range: r, ok: !why.length, why: why.join('・') }); }
  return out;
}
function poseFine(p) {
  if (p === 'idle' || p.startsWith('extra:')) return true;
  if (!poseMemo) { const L = checkPoses(); if (!L.length || L.some(r => r.why === 'よめない')) return true; poseMemo = {}; for (const r of L) { poseMemo[r.pose] = r.ok; if (!r.ok) console.warn(`ポーズ ${r.pose}（${r.image}）は つかわない：${r.why}`); } }
  return poseMemo[p] !== false;
}
function poseImg(p) {
  let n = poseFine(p) ? CH.poses[p] : null; if (!n) for (const s of SUB[p] || ['idle']) if (CH.poses[s] && poseFine(s)) { n = CH.poses[s]; break; }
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
  res.path = path.slice(1).map(([a, b]) => [a + .5, b + .5]); res.then = then;
  if (!res.path.length) { res.then = null; then && then(); } // もう ついている
  return true;
}
function adjacentTo(f) { const [a0, a1, b0, b1] = tilesOf(f); return (a, b) => { const bl = blockedSet(); if (bl.has(a + ',' + b)) return false; return a >= a0 - 1 && a <= a1 && b >= b0 - 1 && b <= b1 && !(a >= a0 && a < a1 && b >= b0 && b < b1) && (a >= a0 && a < a1 || b >= b0 && b < b1); }; }
function useFurniture(f, then) {
  const m = M[f.name];
  return goTo(adjacentTo(f), () => {
    if (m.spot === 'on' || m.spot === 'in') { res.on = f; res.a = f.a + .5; res.b = f.b + .5; res.z = m.seat ?? (m.perch ? m.perch[0] : 0); }
    else face(f.a + .5, f.b + .5);
    likeAdd(f.name, 'use');
    then && then();
  });
}
function face(a, b) { const dx = (a - res.a) - (b - res.b); if (Math.abs(dx) > .05) res.flip = dx < 0; }
const nm = () => R().name;
// 住人の ことば（character.json の greet・try・night・season。なければ どの 住人にも あう ことば）
const WORDS = { greet: { text: '{name}が でむかえに きた' }, try: { look: '{name}は あたらしい {item}を しらべている', use: '{name}は あたらしい {item}を つかってみた' }, night: { off: '{name}は あかりを けした', on: '{name}は あかりを つけた' }, season: { warm: '{name}は {item}の そばで あたたまっている', shade: '{name}は ひかげで すずんでいる' } };
const word = (grp, k, item) => (((CH[grp] || {})[k]) || WORDS[grp][k]).replace(/\{name\}/g, nm()).replace(/\{item\}/g, item || '') + '。';
function think() {
  const n = R().needs; res.greet = null;
  if (!here()) return absentThink();
  const gt = res.pose !== 'sleep' && S.treats.find(t => t.gift && !t.z);
  if (gt && Math.random() < .5) { const it = cmd('feed').items.find(i => i.id === gt.item) || cmd('feed').items.find(i => i.action === 'place_treat'); if (goTo((a, b) => a === gt.a && b === gt.b, () => { face(gt.a + .5, gt.b + .5); res.pose = 'eat'; res.wait = 2.5; res.job = { treat: gt, item: it }; say(`${nm()}は おみやげの ${it.label}を たべている。`); })) return; }
  if (res.pose === 'sleep') { if (n.sleepy > 20) { res.wait = 3; dream(); return; } res.pose = 'idle'; R().sleeping = false; say(`${nm()}は めを さました。げんき いっぱい！`); if (lightsBack()) return; }
  // コインを もっていたら 1かい てまえに もって くる（そのあとも 頭の 上に コイン。タップで うけとる まで）
  if (holdCoins() && !res.brought) { res.brought = true; if (goTo((a, b) => b === 7 && a >= 3 && a <= 4 || a === 7 && b >= 3 && b <= 4, () => { res.pose = 'happy'; res.wait = 5; face(res.a + .5, res.b + .5); say(`${nm()}が コインを もって きた。タップで うけとろう`); })) return; }
  // おなかが すいていても、ごはんが ないときは 1分に1回 おねだりする だけで、ほかの こと（ねる など）を する
  if (n.hunger < 30 && (S.bowl === 'full' || now() - (res.askedAt || 0) > 60000)) {
    const bowl = useList('eat')[0];
    if (!bowl && goOtherRoom('eat')) return;
    if (!bowl) { res.askedAt = now(); bubble('bubble_dots', 3); say(`${nm()}は おなかが すいている。ごはんざらが ほしいな…`); res.wait = 6; return; }
    if (useFurniture(bowl, () => {
      if (S.bowl === 'full') { res.pose = 'eat'; res.wait = 3; res.job = 'eatbowl'; say(`${nm()}は ごはんを たべている。`); }
      else { res.askedAt = now(); bubble(CH.call_bubble || 'bubble_fish', 3); res.pose = 'idle'; res.wait = 6; say(`${nm()}は ごはんが ほしいみたい。`); }
    })) return;
  }
  if (n.sleepy >= 70 || R().sleeping) {
    const bed = useList('sleep')[0];
    if (!bed && goOtherRoom('sleep')) return;
    if (!bed) { bubble('bubble_dots', 3); say(`${nm()}は ねむそう。ねどこが ほしいな…`); res.wait = 8; return; }
    if (!R().sleeping && lightsOut()) return;
    if (useFurniture(bed, () => { res.pose = 'sleep'; R().sleeping = true; dlog('sleep'); bubble('bubble_zzz', 4); res.wait = 5; say(`${nm()}は ${M[bed.name].label.replace(/（.*$/, '')}で ねている。`); })) return;
  }
  if (n.play >= 70) {
    const toy = pick(useList('play').slice(0, 2));
    if (toy && useFurniture(toy, () => { res.pose = 'catch'; res.wait = 10; n.play = clamp(n.play - 40, 0, 100); say(`${nm()}は ${M[toy.name].label.replace(/（.*$/, '')}で あそんでいる。`); })) return;
  }
  if (n.pet >= 80) { if (goTo((a, b) => b === 7 || a === 7, () => { bubble('bubble_heart', 3); res.pose = 'idle'; res.wait = 12; say(`${nm()}は なでてほしそうに こっちを みている。`); })) return; }
  if (['view', 'menu'].includes(ui.mode) && S.setupDone && forced('sniff') !== false && sniffNew()) return;
  if (ui.mode === 'view' && !bird && roll('bird', LIFE().bird.chance) && birdCome()) return;
  if (S.rooms && S.rooms.length > 1 && ui.mode === 'view' && roll('wander', MOVE().wander.chance) && wanderOff()) return;
  if (seasonSpot()) return;
  if (roll('routine', LIFE().routine.chance) && routine()) return;
  if (roll('likes', LIFE().likes.chance) && goFav()) return;
  const wx = weather(), win = S.furniture.find(f => M[f.name].window && M[f.name].fun);
  if (wx && wx.fall && win && Math.random() < LIFE().season.fall_window && doFun(win)) return;
  if (Math.random() < .15) { const fs_ = S.furniture.filter(f => funOf(f)); if (fs_.length && doFun(pick(fs_))) return; }
  const r = Math.random();
  if (r < .2) { const bl = blockedSet(); let t; for (let i = 0; i < 20 && !t; i++) { const a = Math.floor(rnd(0, 8)), b = Math.floor(rnd(0, 8)); if (!bl.has(a + ',' + b)) t = [a, b]; } if (t && goTo((a, b) => a === t[0] && b === t[1], () => { res.pose = 'idle'; res.wait = rnd(8, 14); })) { say(`${nm()}は のそのそ あるいている。`); return; } }
  if (CH.traits.includes('mischief') && Math.random() < .05 && S.mugDay !== dayKey()) { const desk = S.furniture.find(f => f.name === 'desk_2x1'); if (desk && useFurniture(desk, () => { S.mugDay = dayKey(); S.mugOff = true; res.pose = 'idle'; res.wait = 3; bubble('bubble_surprise', 2); say(`${nm()}が マグカップを おとした！`); })) return; }
  if (CH.traits.includes('climber') && r >= .35 && r < .5) { const f = pick(S.furniture.filter(f => M[f.name].perch && !isWall(f))); if (f && goTo(adjacentTo(f), () => { const z = Math.max(...M[f.name].perch); res.hop = { a0: res.a, b0: res.b, z0: 0, a1: f.a + .5, b1: f.b + .5, z1: z, arc: 10, t: 0, dur: .6, done: () => { res.on = f; res.pose = 'sit'; res.wait = rnd(20, 40); } }; say(`${nm()}は ${M[f.name].label.replace(/（.*$/, '')}の うえに のぼった。`); })) return; }
  if (r < .6) { const sp = useList('relax')[0]; if (sp && useFurniture(sp, () => { res.pose = 'sit'; res.wait = rnd(20, 40); say(`${nm()}は ${M[sp.name].label.replace(/（.*$/, '')}で まるくなっている。`); })) return; }
  if (r < .8 && CH.extras && CH.extras.length) { const x = pick(CH.extras); res.pose = 'extra:' + x.pose; res.wait = 6; say(`${nm()}は ${x.label}。`); return; }
  res.pose = 'idle'; res.wait = rnd(8, 16);
  const lines = (CH.talk || []).filter(t => t.lv <= R().affection.level);
  if (lines.length && Math.random() < .35) { const t = pick(lines); say(t.text.replace(/\{name\}/g, nm())); if (t.bubble) bubble(t.bubble, 2); }
  else if (Math.random() < .3) bubble('bubble_dots', 2);
}
function walk(dt) {
  const [ta, tb] = res.path[0], da = ta - res.a, db = tb - res.b, d = Math.hypot(da, db), v = 1.0 * (CH.walk_speed || .6) / .6 * dt * (ui.fast || 1) * gait();
  face(ta, tb);
  if (d <= v) { res.a = ta; res.b = tb; res.path.shift(); if (!res.path.length) { const t = res.then; res.then = null; res.pose = 'idle'; t && t(); } }
  else { res.a += da / d * v; res.b += db / d * v; }
  const gt = gait(); res.frame += dt * Math.min(gt, 1.2); if (res.path.length) res.pose = stepPose(res.frame, gt >= 1.25);
}
function tickRes(dt) {
  birdTick(); inboxTick(); errandTick();
  if (S.rooms && band() === 'ひる') for (const r of S.rooms) if (r.lightsOff) r.lightsOff = false; // ひるに なったら どの へやも もとどおり
  if (res.bubbleT > 0 && (res.bubbleT -= dt) <= 0) res.bubble = null;
  if (outNow()) return; // おつかいちゅうは へやに いない
  if (res.hop) return hopTick(dt);
  if (res.path.length) return walk(dt);
  if (ui.hold) return;
  if (res.wait > 0) { res.wait -= dt * (ui.fast || 1); if (res.wait <= 0 && res.job) finishJob(); return; } // じかんの はやさ（デバッグ）で まちも はやく
  think();
}
function finishJob() {
  const j = res.job; res.job = null;
  if (j === 'eatbowl') { applyEffect(cmd('feed').items.find(i => i.action === 'fill_bowl').effect); S.bowl = 'empty'; dlog('eat'); sfx('eat'); bubble('bubble_heart', 2); res.pose = 'idle'; say(`${nm()}は ごはんを たべおわった。`); }
  if (j && j.treat) { const t = j.treat, it = j.item; S.treats = S.treats.filter(x => x !== t); applyEffect(it.effect, CH.traits.includes('foodie') ? 1.5 : it.favorite ? 1.5 : 1); bubble('bubble_heart', 2); dlog('treat'); sfx('eat'); res.pose = 'idle'; res.z = 0; res.on = null; say(`${nm()}は ${it.label}を たべた！`); }
  save();
}
function hopTick(dt) { // simple jump arc used for perches and pounce
  const h = res.hop; h.t += dt / h.dur; const t = Math.min(1, h.t); if (res.pose !== 'pounce') res.pose = 'jump';
  res.a = h.a0 + (h.a1 - h.a0) * t; res.b = h.b0 + (h.b1 - h.b0) * t; res.z = h.z0 + (h.z1 - h.z0) * t + Math.sin(Math.PI * t) * h.arc;
  if (t >= 1) { res.hop = null; h.done && h.done(); }
}

// ---------- drawing ----------
const els = new Map();
let draws = [];
function add(d) { draws.push(d); }
function placeImg(n, f, extra = {}) { // furniture-like (foot + H)
  const m = M[n], [x, y] = P(f.a, f.b, f.z || 0), foot = extra.foot || m.foot;
  return { n, x: Math.round(x - (foot[1] * 16 + 1)), y: Math.round(y - ((m.kind === 'floor' ? 0 : m.H) + 1)), ...extra }; // ドットの 目に あわせる（はんぱな 位置で 描かない）
}
// 部屋の 下の かげ（「6-1」）：へやの 絵の 下の ふちから 地面に おちる かげ（SHADOW ドット）。部屋が 地面に のって 見える。そとは なし
const SHADOW = 6;
let shadowMemo = null;
function roomShadow(n) {
  if (shadowMemo && shadowMemo.n === n) return shadowMemo.src;
  const I = IM[n]; if (!I || !I.mask) return null;
  const W = I.w, H = I.h, c = document.createElement('canvas'); c.width = W; c.height = H + SHADOW; const x = c.getContext('2d'), im = x.createImageData(W, H + SHADOW);
  const on = (X, Y) => Y >= 0 && Y < H && I.mask[Y * W + X];
  for (let X = 0; X < W; X++) for (let Y = 0; Y < H + SHADOW; Y++) {
    if (on(X, Y)) continue;
    let k = 0; for (let d = 1; d <= SHADOW; d++) if (on(X, Y - d)) { k = d; break; }
    if (!k || (k > 3 && (X + Y) % 2)) continue; // ふちから 3ドットは こく、その さきは いちまつで うすく
    im.data[(Y * W + X) * 4 + 3] = k <= 3 ? 64 : 44;
  }
  x.putImageData(im, 0, 0); shadowMemo = { n, src: c.toDataURL() }; return shadowMemo.src;
}
function build() {
  draws = [];
  const b = band();
  const rm = S.room || START.room;
  add({ key: 'room', n: rm.base && M[rm.base] ? rm.base : 'room_8x8', x: 0, y: 0, k: -1000 });
  const shd = !isYard() && roomShadow(rm.base && M[rm.base] ? rm.base : 'room_8x8'); if (shd) add({ key: 'shadow', n: 'room_shadow', src: shd, x: 0, y: 0, w: 258, h: 216 + SHADOW, k: -1001 });
  add({ key: 'floor', n: rm.flooring, x: 0, y: 0, k: -999 });
  add({ key: 'walls', n: rm.wallpaper, x: 0, y: 0, k: -998 });
  const lt = lightLayers();
  if (lt.wall) add({ key: 'lightw', n: 'light_wall', src: lt.wall, x: 0, y: 0, w: 258, h: 216, k: -100.5, blend: 'screen' });
  if (lt.floor) add({ key: 'lightf', n: 'light_floor', src: lt.floor, x: 0, y: 0, w: 258, h: 216, k: -49, blend: 'screen' });
  if (lt.dark) add({ key: 'dark', n: 'light_dark', src: lt.dark, x: 0, y: 0, w: 258, h: 216, k: 980, blend: 'multiply' });
  for (const f of S.furniture) {
    if (ui.mode === 'yarn' && f === yr.f) continue;
    let n = f.name;
    if (n === 'food_bowl_1x1' && S.bowl === 'empty') n = 'food_bowl_1x1_empty';
    if (M[n].light && !lampsOn()) n = M[n].states.off.image;
    if (M[n].grow) { if (!f.grow) f.grow = { stage: 0, prog: 0, last: '' }; n = M[n].grow[clamp(f.grow.stage, 0, M[n].grow.length - 1)]; }
    if (n === 'desk_2x1' && S.mugOff) { if (S.mugDay !== dayKey() && new Date().getHours() >= 5) S.mugOff = false; else n = 'desk_2x1_nomug'; }
    const src = (M[n].window && glassSrc(n, f, b)) || srcOf(n, b, f.dir === 'left'), foot = footOf(f), d = placeImg(n, f, { foot });
    add({ ...d, src, key: 'f:' + f.id, k: fkey(f), flip: f.dir === 'left', hit: 'f', ref: f, op: ed.drag && ed.drag.f === f ? .55 : 1 });
  }
  // きせつの かざり：いちばん はじめに 置いてある 窓の 上の まんなかに つるす
  const dn = decoNow(), dw = S.furniture.find(f => M[f.name].window), dd = dw && draws.find(x => x.key === 'f:' + dw.id);
  if (dn && M[dn] && dd) { const ty = winTop(dw.name); add({ key: 'deco', n: dn, x: Math.round(dd.x + M[dw.name].w / 2 - M[dn].top[0]), y: dd.y + ty + 1, k: dd.k + .001 }); }
  if (bird && bird.w && S.furniture.includes(bird.w)) { const bd = draws.find(x => x.key === 'f:' + bird.w.id), fl = bird.fly ? Math.min(1, (now() - bird.fly) / 900) : 0; if (bd) { const bn = bird.fly || Math.floor(now() / 600) % 5 === 4 ? 'fx_bird_2' : 'fx_bird_1'; add({ key: 'bird', n: bn, x: Math.round(bd.x + M[bird.w.name].w / 2 - M[bn].w / 2 + fl * 10), y: Math.round(bd.y + M[bird.w.name].h * .62 - M[bn].h - fl * 16), k: bd.k + .002, op: 1 - fl, flip: bird.w.dir === 'left' }); } }
  for (const t of S.treats) add({ ...placeImg(t.name, t), key: 't:' + t.id, k: (t.on ? fkey(t.on) + .03 : t.a + t.b + 1) });
  if (ui.mode === 'edit' && ed.drag) {
    const f = ed.drag.f, ok = fits(f, null), [fa, fb] = footOf(f);
    // おやつを おく ときと おなじ 見せかた：おける マスに spot_marker、いま かさなっている マスは きいろ（おけなければ あか）
    if (isWall(f)) add({ key: 'wgrid', n: 'wall_grid', src: wallGridImg(f, ok), x: 0, y: 0, w: 258, h: 216, k: -100.4 });
    if (!isWall(f)) { for (const [sa, sb] of dragSpots(f)) add({ ...placeImg('spot_marker', { a: sa, b: sb }), key: `sp${sa},${sb}`, k: -47 });
      for (let i = 0; i < fa; i++) for (let j = 0; j < fb; j++) add({ ...placeImg(ok ? 'tile_ok_1x1' : 'tile_ng_1x1', { a: f.a + i, b: f.b + j }), key: `tile${i}${j}`, k: -46 }); }
    if (ed.drag.isNew) { const d = placeImg(f.name, f, { foot: footOf(f) }); add({ ...d, src: srcOf(f.name, b, f.dir === 'left'), key: 'ghost', k: 900, flip: f.dir === 'left', op: .6 }); }
  }
  if (ui.mode === 'treat') {
    for (const s of tr.spots) add({ ...placeImg('spot_marker', s), key: `sp${s.a}${s.b}${s.z}`, k: s.on ? fkey(s.on) + .02 : -47, op: s.z ? 0 : 1 });
    for (const s of tr.spots.filter(s => s.z)) { const [x, y] = P(s.a + .5, s.b + .5, s.z); add({ key: `spk${s.a}${s.b}`, n: 'fx_sparkle', x: x - 4, y: y - 14 - (Math.floor(clock * 3) % 2) * 2, k: 950 }); }
    if (tr.ghost) { const g = tr.ghost; if (g.ok && !g.z) add({ ...placeImg('tile_ok_1x1', g), key: 'tok', k: -46 }); add({ ...placeImg(tr.item.image, g), key: 'tg', k: 960, op: .8 }); }
  }
  if (ui.mode === 'yarn') add({ ...placeImg('yarn_ball_1x1', { a: yr.a - .5, b: yr.b - .5 }), src: srcOf('yarn_ball_1x1', b), key: 'yarn', k: yr.a + yr.b, hit: 'yarn' });
  // resident
  if (gst) { const gn = poseImg(gst.pose), gm = M[gn], [gx, gy] = P(gst.a, gst.b, 0); add({ key: 'guest', n: gn, src: guestSrc(gn), x: gx - gm.anchor[0], y: gy - gm.anchor[1] + 1, k: gst.a + gst.b + .005, flip: gst.flip, hit: 'guest' }); }
  if (ui.mode !== 'setup' && here() && !outNow()) {
    const n = poseImg(res.pose), m = M[n], [x, y] = P(res.a, res.b, res.z);
    const k = res.on ? fkey(res.on) + (M[res.on.name].spot === 'in' ? -.02 : .02) : res.a + res.b + .01 + (res.z > 0 ? 2 : 0);
    let dx = 0; if (res.pose === 'eat' && !CH.poses.eat) dx = 0;
    const bob = (res.pose === 'eat' && !CH.poses.eat) ? Math.floor(clock * 2.5) % 2 : 0;
    add({ key: 'res', n, src: resSrc(n), x: x - m.anchor[0] + dx, y: y - m.anchor[1] + 1 + bob, k, flip: res.flip, hit: 'res' });
    // きせかえ：ポーズの 画像の head（ぼうし）・face（メガネ）・neck（くびわ）・back（はね）に 小物の at を あわせる。behind の 小物は 住人の うしろ
    for (const [slot, wn] of Object.entries(S.wear.on || {})) {
      const W_ = M[wn], pt = wn && W_ && m[slot]; if (!pt) continue;
      const x0 = x - m.anchor[0] + dx, y0 = y - m.anchor[1] + 1 + bob, wx = res.flip ? x0 + (m.w - pt[0]) - (W_.w - W_.at[0]) : x0 + pt[0] - W_.at[0];
      add({ key: 'wear' + slot, n: wn, src: srcOf(wn), x: Math.round(wx), y: Math.round(y0 + pt[1] - W_.at[1]), k: k + (W_.behind ? -.0011 : ({ face: .0012, head: .0011, neck: .00105 })[slot] || .001), flip: res.flip });
    }
    const bn = res.bubble || (holdCoins() && ['view', 'menu', 'pet'].includes(ui.mode) ? CMD.coins.drop.image : null);
    if (bn) { const B = M[bn], bx = res.flip ? m.w - m.bubble_at[0] : m.bubble_at[0]; add({ key: 'bub', n: bn, x: clamp(x - m.anchor[0] + bx, 0, 258 - B.w), y: Math.max(0, y - m.anchor[1] + m.bubble_at[1] - B.h), k: 990 }); }
    if (ui.mode === 'wand' && wd.exc > 0 && wd.phase !== 'result') {
      // excitement shown in the panel; swish lines near the feather when shaking fast
      if (wd.swish > 0) add({ key: 'sw', n: 'fx_swish', x: wd.X - 22, y: wd.Y - 2, k: 995 });
    }
  }
  const fo = fallOverlay(); if (fo) add({ key: 'fall', n: 'fall', src: fo, x: 0, y: 0, w: 258, h: 216, k: 1500 });
  for (const fx of fxs) add({ key: 'fx' + fx.id, n: fx.n, x: fx.x, y: fx.y - (fx.rise ? (1 - fx.t / fx.dur) * 6 : 0), k: 998 });
  if (ui.mode === 'wand' && wd.phase !== 'result') { const H = IM.toy_wand, [hx, hy] = M.toy_wand.hotspot; add({ key: 'wand', n: 'toy_wand', src: H.src, x: wd.X - hx * 2, y: wd.Y - hy * 2, w: 72, h: 72, k: 2000 }); }
  if (ui.mode === 'pet') { const [hx, hy] = M.hand_pet.hotspot; add({ key: 'hand', n: 'hand_pet', x: pt.X - hx * 2, y: pt.Y - hy * 2, w: 40, h: 40, k: 2000 }); }
  draws.sort((p, q) => p.k - q.k);
}
// そとの 雨・ゆき：にわの 上の 空気（地面の ひしがたと 壁の 高さの 六角形）に ふらせる
const fallMemo = {};
function fallOverlay() {
  const wx = weather(); if (!isYard() || !wx || !wx.fall) return null;
  const snow = wx.fall === 'snow', f = Math.floor(clock * (snow ? 3 : 8)) % 8, k = wx.fall + f; if (fallMemo[k]) return fallMemo[k];
  const c = document.createElement('canvas'); c.width = 258; c.height = 216; const g = c.getContext('2d');
  g.beginPath(); [P(0, 0, 80), P(8, 0, 80), P(8, 0, 0), P(8, 8, 0), P(0, 8, 0), P(0, 8, 80)].forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.clip();
  for (let i = 0; i < (snow ? 70 : 90); i++) {
    const x0 = (i * 53 + (i * i) % 17) % 258, y0 = (i * 97) % 216;
    if (snow) { const y = (y0 + f * 3) % 216, x = x0 + ((f + i) % 4 < 2 ? 0 : 1); g.fillStyle = '#FFFFFF'; g.fillRect(x, y, 2, 2); }
    else { const y = (y0 + f * 27) % 216; g.fillStyle = 'rgba(214,232,250,.85)'; g.fillRect(x0, y, 1, 5); g.fillRect(x0 - 1, y + 5, 1, 1); }
  }
  return (fallMemo[k] = c.toDataURL());
}
// 壁かけを うごかす ときの 壁の マス目：その 壁の 1マス ごとの たての 点線と、いま かさなる マス（よこ マス数 × 高さ）を みどり（おけなければ あか）の いちまつで
const wgMemo = {};
function wallGridImg(f, ok) {
  const L = f.dir === 'left', m = M[f.name], c0 = wallCol(f), n = wallCols(m), k = [L, c0, n, f.z, m.H, ok, isYard()].join(':'); if (wgMemo.k === k) return wgMemo.v;
  const cv = document.createElement('canvas'); cv.width = 258; cv.height = 216; const x = cv.getContext('2d'), im = x.createImageData(258, 216), put = (X, Y, h) => { if (X < 0 || X >= 258 || Y < 0 || Y >= 216) return; const v = hx2(h), o = (Y * 258 + X) * 4; im.data[o] = v[0]; im.data[o + 1] = v[1]; im.data[o + 2] = v[2]; im.data[o + 3] = 255; };
  const [c1, c2, ln] = ok ? ['#6FD39A', '#B8EDCB', '#2E9A5C'] : ['#F07C7C', '#F8C0C0', '#C83E3E'];
  for (let Y = 0; Y < 216; Y++) for (let X = 0; X < 258; X++) { const s = surfAt(X, Y, isYard()); if (!s || s.t !== 'w' || (s.a === 0) !== L) continue; const q = L ? s.b : s.a;
    if (q >= c0 && q <= c0 + n && s.z >= f.z && s.z <= f.z + m.H) put(X, Y, (X + Y) % 2 ? c1 : c2); }
  for (let c = 0; c <= 8; c++) { const [X, Y0] = L ? P(0, c, 0) : P(c, 0, 0), Xi = Math.min(257, Math.round(X) - (L ? 1 : 0)); for (let z = 0; z <= 80; z += 2) put(Xi, Math.round(Y0 - z) - 1, c >= c0 && c <= c0 + n ? ln : '#FFF6E0'); }
  x.putImageData(im, 0, 0); wgMemo.k = k; return (wgMemo.v = cv.toDataURL());
}
// もようがえで うごかしている 家具が おける マス（その むきで どこかに おける ときに かさなる マスを ぜんぶ）
function dragSpots(f) {
  const d = ed.drag; if (d.spots && d.spotsDir === f.dir) return d.spots;
  const [fa, fb] = footOf(f), g = { ...f }, set = new Set();
  for (let a = 0; a + fa <= 8; a++) for (let b = 0; b + fb <= 8; b++) { g.a = a; g.b = b; if (fits(g, f)) for (let i = 0; i < fa; i++) for (let j = 0; j < fb; j++) set.add((a + i) + ',' + (b + j)); }
  d.spotsDir = f.dir; return (d.spots = [...set].map(k => k.split(',').map(Number)));
}
function paint() {
  build();
  const seen = new Set();
  draws.forEach((d, i) => {
    seen.add(d.key); let el = els.get(d.key);
    if (!el) { el = new Image(); el.crossOrigin = 'anonymous'; el.alt = ''; el.draggable = false; stage.appendChild(el); els.set(d.key, el); }
    const src = d.src || IM[d.n].src; if (el.getAttribute('src') !== src) el.src = src;
    const w = d.w || M[d.n].w, h = d.h || M[d.n].h;
    el.style.cssText = `left:${d.x}px;top:${d.y}px;width:${w}px;height:${h}px;z-index:${i};opacity:${d.op ?? 1};${d.flip ? 'transform:scaleX(-1);' : ''}${d.blend ? 'mix-blend-mode:' + d.blend + ';' : ''}`;
    el.dataset.n = d.n;
  });
  for (const [k, el] of els) if (!seen.has(k)) { el.remove(); els.delete(k); }
}
let scale = 1;
const RBAR_H = 48; // へやの バー（40px＋上下 4px）。部屋の 絵は いつも この ぶんを あけて 上に おさめる（バーに かからない）
function fit() {
  const w = box.clientWidth, h = Math.max(60, box.clientHeight - RBAR_H); scale = Math.min(w / 258, h / 216);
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
// ゲージは プログレスバー：わくの 中を 値（0〜100）の ぶんだけ 左から ぬる（ドットに あわせて 1px ずつ）
const pbar = (v, w, col, cls = '') => `<span class="pbar ${cls}" style="width:${w}px"><i style="width:${clamp(Math.round(v), 0, 100)}%;background:${col}"></i></span>`;
// わくわく（ねこじゃらし）は 1マス＝1 の かずなので マスの まま
const gauge = (v, n, col) => `<span class="gauge">${Array.from({ length: n }, (_, i) => `<i style="${i < v ? 'background:' + col : ''}"></i>`).join('')}</span>`;
// ゲージは data/commands.json の gauges のとおり、どれも「いっぱい＝まんぞく」で見せる（保存する値はそのまま）
const LOW_COLOR = '#E0453E';
const gOf = need => CMD.gauges.items.find(g => g.need === need);
const gVal = g => Math.round(g.invert ? 100 - R().needs[g.need] : R().needs[g.need]);
const gLow = v => v <= CMD.gauges.low;
// なつきの アイコン（ハート）。しあわせ（pet）の ゲージは 星に して かぶらないように する
const AFF_ICON = () => (CMD.affection && CMD.affection.icon) || 'icon_heart';
// 名前は 4文字ぶんの はばに 固定して、ゲージの 左はしを そろえる（ひくいときは マスだけ 赤。名前の色・「！」は かえない）
const PBW = { 6: 88, 8: 118 }; // むかしの マス 6こ・8こと おなじ はば
// 01 は せまい 画面でも はみ出さないように、はば 88px を さいだいに して ちぢめる
const gBar = (g, n) => { const v = gVal(g), lo = gLow(v); return `<span class="row nw" style="gap:4px;flex:1;min-width:0"><span class="gl${lo ? ' low' : ''}">${esc(g.label)}</span>${pbar(v, PBW[n] || 88, lo ? LOW_COLOR : g.color, (n === 6 ? 'fl' : '') + (lo ? ' lo' : ''))}</span>`; }; // ひくい：赤・てんめつ・名前も 赤（色だけに たよらない）
// ゲージの ウィンドウ：4つの ゲージと、なつき Lv.（ハート）。タップで 04 ステータス
// なつきの ハートは とどいた Lv. の かずだけ（まだの ぶんの わくは 出さない。10こ より おおければ ♥×Lv.）
const hearts = lv => `<span class="hearts">${lv <= 10 ? '♥'.repeat(lv) : '♥×' + lv}</span>`;
const hud = () => `<button class="win hudw" data-act="status" aria-label="ステータス"><div class="hud">${CMD.gauges.items.map(g => `<div class="row">${ic(g.icon, 's')}${gBar(g, 6)}</div>`).join('')}
  <div class="row" style="grid-column:1/-1">${ic(AFF_ICON(), 's')}<span class="row nw" style="gap:4px;flex:1;min-width:0"><span class="gl">なつき</span>${hearts(R().affection.level)}</span><span class="more nw">くわしく ▶</span></div></div></button>`;
const hhmm = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
// 名前が 長いときは 文字を 小さくして ウィンドウに おさめる（11px まで。それでも 入らなければ …）
// 1行で 12px まで 小さくしても 入らなければ、11px で 2行に する（それでも 入らなければ …）
function fitText(el, max, min1) {
  if (!el) return; el.classList.remove('two'); let f = max; el.style.fontSize = f + 'px';
  while (el.scrollWidth > el.clientWidth && f > min1) el.style.fontSize = (--f) + 'px';
  if (el.scrollWidth > el.clientWidth) { el.style.fontSize = '11px'; el.classList.add('two'); }
}
// 上の バー（名前・コイン・時刻）は 出さない。その ぶん 部屋を 上に 大きく 見せる。名前・コインは 04 ステータスで 見る
function renderTop() { top_.innerHTML = ''; for (const id of ['menuCoins', 'stCoins']) { const e = document.getElementById(id); if (e && e.lastChild && e.lastChild.nodeType === 3 && e.lastChild.textContent !== String(W().coins)) e.lastChild.textContent = W().coins; } }
const cmd = id => CMD.commands.find(c => c.id === id);
const shownCmds = () => CMD.commands.filter(c => !c.hidden); // hidden: true の コマンドは いまは 出さない（しくみは のこす）
// effect は保存する値の増減。ゲージは見せる向きに直す（pet −15 → しあわせ +15）
// なつき（affection）は 画面に出さない
const effPairs = e => Object.entries(e || {}).filter(([k]) => gOf(k)).map(([k, v]) => { const g = gOf(k); if (g && g.invert) v = -v; return [g ? g.label : 'なつき', `${v > 0 ? '+' : '−'}${Math.abs(v)}`]; });
const effText = e => effPairs(e).map(([l, v]) => `${l} ${v}`).join('・');
// メニューの1マス：1行目 ふえるもの、2行目 へるもの（赤）。ゲージは アイコン＋数、なつきは 文字
// メニューの 数：ゲージは その アイコン、なつき（affection）は なつきの アイコン（ハート）。ふえる もの・へる もの（赤）を 1行に ならべる
const effChip = (k, v, low) => { const g = gOf(k); return `<span class="row nw${low ? ' low' : ''}" style="gap:1px">${ic(g ? g.icon : AFF_ICON(), 'xs')}${v}</span>`; };
const effLines = e => { const ps = Object.entries(e || {}).filter(([k]) => gOf(k) || k === 'affection').map(([k, v]) => { const g = gOf(k); return [k, g && g.invert ? -v : v]; });
  const up = ps.filter(([, v]) => v > 0), dn = ps.filter(([, v]) => v < 0);
  // 1行に 2つまで（3つなら 1行目に 2つ・2行目に 1つ）。2行ぶんの たかさは いつも おなじ（マスの ならびが そろう）
  const all = up.concat(dn), cut = Math.ceil(all.length / 2), rows = all.length > 2 ? [all.slice(0, cut), all.slice(cut)] : [all];
  return `<span class="eff">${rows.map(r => fitBox(`<span class="row sub" style="gap:6px;line-height:14px">${r.map(([k, v]) => effChip(k, (v > 0 ? '+' : '−') + Math.abs(v), v < 0)).join('')}</span>`, 12, 10)).join('')}</span>`; };
// 入りきらない 文字：まず 小さく（min まで）。それでも 入らなければ ゆっくり よこに スクロールして ぜんぶ 見せる（fitAll）
const fitBox = (html, max = 16, min = 12) => `<span class="fit" data-max="${max}" data-min="${min}"><span class="mq">${html}</span></span>`;
function fitAll(root = document) {
  // せつめい（text）は 2行まで おりかえす。入らなければ 文字を 小さく（12→10px）
  for (const el of root.querySelectorAll('.ftx')) { const max = +el.dataset.max || 12, min = +el.dataset.min || 10; let f = max; el.style.fontSize = f + 'px'; while (el.scrollHeight > el.clientHeight + .5 && f > min) el.style.fontSize = (--f) + 'px'; }
  for (const el of root.querySelectorAll('.fit')) {
    const mq = el.firstElementChild; if (!mq) continue; const max = +el.dataset.max || 16, min = +el.dataset.min || 12;
    el.classList.remove('run'); let f = max; el.style.fontSize = f + 'px';
    while (mq.scrollWidth > el.clientWidth + .5 && f > min) el.style.fontSize = (--f) + 'px';
    const over = mq.scrollWidth - el.clientWidth;
    if (over > .5 && el.clientWidth > 0) { el.style.setProperty('--x', -Math.ceil(over) + 'px'); el.style.setProperty('--d', (2.4 + over / 18).toFixed(1) + 's'); el.classList.add('run'); }
  }
}
// できない ときの みじかい りゆう（メニューの マスの 中に 出す。ながい りゆうは おした ときの メッセージ）
function offShort(it) {
  if (outNow() && ['errand', 'walk', 'fish', 'pet', 'call', 'wand', 'yarn'].includes(it.action)) return `おつかいちゅう（あと ${errandLeft()}ぷん）`;
  if (it.tired && R().needs.sleepy >= it.tired) return 'ねむそう';
  if (it.price && W().coins < it.price) return 'コインが たりない';
  if (it.limit === 'treat' && R().treatsToday.count >= CMD.limits.treat.per_day) return 'きょうは おしまい';
  if (it.action === 'yarn' && !S.furniture.some(f => f.name === 'yarn_ball_1x1')) return 'へやに ない';
  if (it.action === 'fill_bowl' && S.bowl === 'full') return 'いっぱい';
  return '';
}
function itemOff(it) {
  if (outNow() && ['errand', 'walk', 'fish', 'pet', 'call', 'wand', 'yarn'].includes(it.action)) return `${nm()}は おつかいに いっているよ。あと ${errandLeft()}ぷん`;
  if (it.tired && R().needs.sleepy >= it.tired) return `${nm()}は つかれて ねむそう。ねて げんきに なったら あそべるよ`;
  if (it.price && W().coins < it.price) return short(it.price);
  if (it.limit === 'treat' && R().treatsToday.count >= CMD.limits.treat.per_day) return 'おやつは きょうは もう おしまい。あしたの 4:00 に もどるよ';
  if (it.action === 'yarn' && !S.furniture.some(f => f.name === 'yarn_ball_1x1')) return 'へやに けいとだまが ないよ。もようがえで おいてね';
  return '';
}
function renderPanel() {
  const m = ui.mode;
  if (m === 'view') panel.innerHTML = `<div class="win" style="flex:none;height:112px;padding:6px 10px"><div class="cmd${shownCmds().length > 4 ? ' c3' : ''}${shownCmds().length > 6 ? ' c4' : ''}">${shownCmds().map(c => `<button data-cmd="${c.id}">${ic(c.icon)}${esc(c.label)}</button>`).join('')}</div></div>${hud()}`;
  else if (m === 'menu') {
    const c = cmd(ui.cmd), left = CMD.limits.treat.per_day - R().treatsToday.count;
    const right = c.id === 'feed' ? `<span class="row t12 nw">おやつ あと${left}かい <span class="dots">${[0, 1, 2].map(i => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span></span>`
      : ''; // あそぶ は たのしい だけで なく いろいろ かわるので、見出しに ゲージは 出さない
    // コインは 上の バーに ないので、ねだんの ある メニューは 見出しに いまの コインを 出す
    const coinsHd = c.items.some(it => it.price) ? `<span class="row t12 nw" id="menuCoins" style="gap:2px;margin-left:8px">${ic(CMD.coins.icon, 'xs')}${W().coins}</span>` : '';
    panel.innerHTML = `<div class="win"><div class="hd"><span class="row t12 nw">${ic(c.icon, 's')}${esc(c.label)}${coinsHd}</span>${right}</div>
      <div class="grid">${c.items.map(it => `<button data-item="${it.id}" class="${itemOff(it) || offShort(it) ? 'off' : ''}"><span class="th">${it.icon ? `<img src="${IM[it.icon].src}" style="width:28px;height:28px" alt="">` : `<img src="${IM[it.image].src}" style="width:${M[it.image].w * 1.1}px" alt="">`}</span>
        <span class="nfo"><span class="row t16 nw" style="gap:6px">${fitBox(esc(it.label), 16, 12)}${it.price ? `<span class="row t12 nw sub" style="gap:1px;margin-left:auto;flex:none">${ic(CMD.coins.icon, 'xs')}${it.price}</span>` : ''}</span>${offShort(it) ? `<span class="eff why t12">${esc(offShort(it))}</span>` : it.effect ? effLines(it.effect) : `<span class="eff ftx t12 sub" data-max="12" data-min="10">${esc(it.text || '')}</span>`}</span></button>`).join('')}</div>
      <div class="back"><button data-act="menu-back">${ic('icon_back', 's')}もどる</button></div></div>`;
  }
  else if (m === 'treat') panel.innerHTML = modePanel('ゆびで おやつを うごかして はなす', 'きいろい マス・キラキラの ところに おける', 'やめる') + hud();
  else if (m === 'pet') panel.innerHTML = modePanel(gBar(gOf('pet'), 8), 'あたま・ほっぺが すき。しっぽは いや') + hud();
  else if (m === 'yarn') panel.innerHTML = modePanel('ゆびで はじいて ころがす', 'かぐに あたると はねかえる') + hud();
  else if (m === 'wand') {
    // けっか：きまった 4行（かず・ふえる・へる・ボタン）。どの 画面でも パネルに おさまる
    if (wd.phase === 'result') { const e = wd.eff || cmd('play').items.find(i => i.action === 'wand').effect, ps = Object.entries(e).filter(([k]) => gOf(k) || k === 'affection').map(([k, v]) => { const g = gOf(k); return [k, g && g.invert ? -v : v]; });
      const chip = (n, v) => `<span class="row nw" style="gap:2px">${ic(n, 's')}${v}</span>`, coin = wd.catches * CMD.coins.wand_catch;
      const up = ps.filter(([, v]) => v > 0).map(([k, v]) => chip(gOf(k) ? gOf(k).icon : AFF_ICON(), '+' + v)).concat(coin ? [chip(CMD.coins.icon, '+' + coin)] : []), dn = ps.filter(([, v]) => v < 0).map(([k, v]) => chip(gOf(k).icon, '−' + Math.abs(v)));
      panel.innerHTML = `<div class="win wres"><div class="t16 nw" style="text-align:center">つかまえた ${wd.catches}かい・すかっ ${wd.misses}かい</div>
      <div class="row t16 nw sub" style="justify-content:center;gap:14px">${up.join('')}</div><div class="row t16 nw low" style="justify-content:center;gap:14px">${dn.join('')}</div>
      <div class="row" style="gap:10px"><button class="win hot btn" data-act="wand-again"><span class="t16 nw">▶ もういっかい</span></button><button class="win btn" data-act="mode-end"><span class="row t16 nw">${ic('icon_check', 's')}かんりょう</span></button></div></div>`; }
    else panel.innerHTML = modePanel(`<span id="wexc">わくわく ${gauge(Math.floor(wd.exc), 5, '#F7B23A')}</span>　つかまえた ${wd.catches}/5`, wandTip()) + hud();
  }
  else if (m === 'edit') renderCatalog();
  else if (m === 'dress') renderDress();
}
const modePanel = (t, tip, btn = 'かんりょう') => `<div class="win" style="flex:none;height:136px;padding:8px 14px"><div class="t16 nw">${t}</div><div class="t12 sub nw" id="mtip" style="margin-top:4px">${tip}</div>
  <button class="win btn" data-act="mode-end" style="margin-top:8px;min-height:44px"><span class="row t16 nw">${ic(btn === 'かんりょう' ? 'icon_check' : 'icon_close', 's')}${btn}</span></button></div>`;
function render() { renderTop(); renderPanel(); renderGoals(); renderTag(); }
new MutationObserver(() => fitAll(panel)).observe(panel, { childList: true, subtree: true }); new ResizeObserver(() => fitAll(panel)).observe(panel); if (document.fonts) document.fonts.ready.then(() => fitAll(panel));
// はじめての めあて（S.goals）：なでる・おやつ・もようがえ。ぜんぶ できたら コイン。へやの 左上に 出す（へやの タップは じゃま しない）
const GOALS = [['pet', 'なでてみよう', 'あそぶ → なでる'], ['treat', 'おやつを あげよう', 'ごはん → おやつ'], ['edit', 'もようがえ してみよう', 'もようがえ → かんりょう']];
const GOAL_COINS = 30;
function overRoom(id) { let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; $('#app').appendChild(el); } el.style.top = (box.offsetTop + 4) + 'px'; return el; }
function renderGoals() {
  const G = S && S.goals, on = G && !G.done && S.setupDone && (ui.mode === 'view' || ui.mode === 'menu');
  const el = overRoom('goals'); el.className = on ? 'win on' : 'win'; if (!on) return;
  const nx = GOALS.find(([k]) => !G[k]);
  el.innerHTML = `<div class="row t12" style="justify-content:space-between;gap:6px"><span>めあて</span><button data-act="goals-hide" aria-label="めあてを とじる">${ic('icon_close', 'xs')}</button></div>${GOALS.map(([k, t]) => `<div class="t12 nw${G[k] ? ' did' : ''}">${G[k] ? '✓' : '・'} ${t}</div>`).join('')}${nx ? `<div class="t12 sub nw">${nx[2]}</div>` : ''}`;
}
function goalDone(k) {
  const G = S && S.goals; if (!G || G.done || G[k]) return; G[k] = true;
  if (GOALS.every(([x]) => G[x])) { G.done = true; W().coins += GOAL_COINS; renderTop(); sfx('coin'); toast(`めあてを ぜんぶ できた！ コイン +${GOAL_COINS}`); }
  save(); renderGoals();
}
// へやの 右上の インジケーター：おつかいの のこり じかん
function renderTag() { const el = overRoom('roomTag'), t = outNow() && S.setupDone ? `${nm()}は おつかいちゅう・あと ${errandLeft()}ぷん` : ''; el.className = t ? 'win on t12 nw' : 'win t12 nw'; if (el.textContent !== t) el.textContent = t; }
let toastT;
function toast(t) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; $('#app').appendChild(el); } el.textContent = t; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 2500); }

// clicks on buttons
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (ov.contains(b) && e.detail > 0 && downAt < ovAt) return; // キーボード・プログラムからの クリック（detail 0）は とおす
  if (b.dataset.cmd) { const c = cmd(b.dataset.cmd); if (c.action === 'edit') return enterEdit(); if (c.action === 'dress') return enterDress(); if (c.action === 'settings') return openSettings();
    if (outNow() && ['play', 'dress'].includes(c.id)) return say(`${nm()}は おつかいに いっているよ。あと ${errandLeft()}ぷん`);
    if (!here() && c.id === 'play') return say(`${nm()}は ${roomName(R().roomNo)}で ねている。`); ui.mode = 'menu'; ui.cmd = c.id; say(`${c.label}：なにを する？`); render(); return; }
  if (b.dataset.item) { const it = cmd(ui.cmd).items.find(x => x.id === b.dataset.item), off = itemOff(it); if (off) return say(off); return doItem(it); }
  const a = b.dataset.act;
  if (a === 'goals-hide') { if (S.goals) { S.goals.done = true; save(); } renderGoals(); return; }
  if (a === 'menu-back') { ui.mode = 'view'; say(idleMsg()); render(); }
  if (a === 'mode-end') endMode();
  if (a === 'wand-again') startWand();
  if (a === 'edit-cancel') exitEdit(false);
  if (a === 'edit-done') exitEdit(true);
  if (a === 'rot') rotateSel();
  if (a === 'zup' || a === 'zdown') liftSel(a === 'zup' ? 1 : -1);
  if (a === 'del') deleteSel();
  if (a === 'ok') { ed.sel = null; pop.style.display = 'none'; }
  if (a === 'tab') { ed.tab = b.dataset.tab; ed.page = 0; renderCatalog(); }
  if (a === 'pg') { ed.page += +b.dataset.d; renderCatalog(); }
  if (a === 'close-ov') closeOv();
  if (a === 'order') openOrder();
  if (a === 'debug' && DEBUG) openDebug();
  if (a === 'dbg-close') closeDebug();
  if (a === 'dbg-tab') { dbgTab = b.dataset.k; ov.querySelector('.dbg').scrollTop = 0; openDebug(); ov.querySelector('.dbg').scrollTop = 0; }
  if (a === 'dbg-step') { const i = ov.querySelector(`[data-dbk="${b.dataset.k}"]`); dbgApply(b.dataset.k, (parseFloat(i && i.value) || 0) + +b.dataset.d); }
  if (a === 'dbg-set') dbgSet(b.dataset.k, b.dataset.v);
  if (a === 'dbg-do') dbgDo(b.dataset.k);
  if (a === 'status' && (ui.mode === 'view' || ui.mode === 'menu')) openStatus();
  if (a === 'setup-done') finishSetup();
  if (a === 'avatar') pickSampleAvatar(b.dataset.v);
  if (a === 'redraw') toast('しさくばんは サンプルの すがたで くらします');
  if (a === 'coat') { R().variant = b.dataset.v; showSetup(); }
  if (a === 'shoot') shoot();
  if (a === 'share-now') sharePhoto();
  if (a === 'room-go') { const i = +b.dataset.i; if (i !== S.here) goRoom(i); }
  if (a === 'room-up' || a === 'room-down') { moveRoom(+b.dataset.i, a === 'room-up' ? -1 : 1); openSettings(); }
  if (a === 'room-rename') openRename(+b.dataset.i);
  if (a === 'room-name') renameRoom();
  if (a === 'diary') openDiary();
  if (a === 'snd') toggleSound(b.dataset.k);
  if (a === 'upd-check') checkUpdate();
  if (a === 'req-upd') { const r = reqAdd('update'); toast(r.ok ? 'Muse に たのんだよ' : r.reason); const ru = document.getElementById('reqUpd'); if (ru) ru.innerHTML = reqUpdHtml(); }
  if (a === 'req-furn') { const el = document.getElementById('reqIn'), r = reqAdd('furniture', el ? el.value : ''); toast(r.ok ? 'Muse に たのんだよ' : r.reason); if (r.ok) openOrder(); }
  if (a === 'dress-end') exitDress();
  if (a === 'wear-tab') { dr.tab = b.dataset.tab; dr.page = 0; renderDress(); }
  if (a === 'wear-pg') { dr.page += +b.dataset.d; renderDress(); }
  if (a === 'wear-off') { const t = wearTabs().find(x => x.id === dr.tab); for (const sl of (t && t.slots) || []) delete S.wear.on[sl]; say('はずした。'); save(); renderDress(); }
  if (a === 'away-ok') { closeOv(); greet(); }
  if (a === 'album-open') openAlbum(+b.dataset.i);
  if (a === 'album-del') delAlbum(+b.dataset.i);
  if (a === 'album') openAlbum();
  if (a === 'cam-frame') { cam.frame = b.dataset.v; camRedraw(); }
  if (a === 'cam-stamp') { cam.stamp = cam.stamp === b.dataset.v ? null : b.dataset.v; camTools(); }
  if (a === 'cam-clear') { cam.stamps = []; camRedraw(); }
  if (a === 'visit-share') shareCard();
  if (a === 'visit-take') takeCard($('#cardIn') && $('#cardIn').value);
  if (a === 'visit-sample') takeCard(sampleCard());
  if (a === 'guestbook') openGuestbook();
  if (a === 'status-back') openStatus();
  if (a === 'friend-call') friendCall(b.dataset.id);
  if (a === 'friend-del') friendDel(b.dataset.id);
  if (a === 'friend-block') friendBlock(b.dataset.id, b.dataset.name);
  if (a === 'friend-unblock') friendUnblock(b.dataset.id);
  if (a === 'link-take') { const c = linkCard; linkCard = null; closeOv(); if (c) takeCard(c); }
  if (a === 'mg-quit') mgQuit();
  if (a === 'mg-again') mgAgain();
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
  if (act === 'photo_album') { ui.mode = 'view'; render(); return openAlbum(); }
  if (act === 'visit_card') { ui.mode = 'view'; render(); return openCard(); }
  if (act === 'visit_receive') { ui.mode = 'view'; render(); return openReceive(); }
  if (act === 'guestbook') { ui.mode = 'view'; render(); return openGuestbook(); }
  if (act === 'friends') { ui.mode = 'view'; render(); return openFriends(); }
  if (act === 'errand') return startErrand(it);
  if (act === 'walk' || act === 'fish') return mgOpen(act, it);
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
  if (ptr.id !== null || e.target.closest('#pop') || e.target.closest('.roombar')) return; // the rotate/delete buttons handle their own taps
  ptr.id = e.pointerId; box.setPointerCapture(e.pointerId);
  const [X, Y] = toDots(e); Object.assign(ptr, { x0: e.clientX, y0: e.clientY, t0: now(), moved: false, X0: X, Y0: Y, hist: [[now(), X, Y]] });
  const m = ui.mode;
  if (m === 'view' || m === 'menu') {
    ptr.hit = hitTest(X, Y, 'res');
    ptr.gst = ptr.hit || !gst ? null : hitTest(X, Y, 'guest', 2);
    ptr.furn = ptr.hit || ptr.gst ? null : hitTest(X, Y, 'f');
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
  if ((m === 'view' || m === 'menu') && tap && ptr.hit && !ptr.used && e.type === 'pointerup') { if (holdCoins()) takeCoins(); else petTap('pon'); }
  else if ((m === 'view' || m === 'menu') && tap && ptr.gst && e.type === 'pointerup') playGuest();
  else if ((m === 'view' || m === 'menu') && tap && ptr.furn && e.type === 'pointerup') furnTap(ptr.furn.ref);
  else if ((m === 'view' || m === 'menu') && tap && e.type === 'pointerup') lookAt(X);
  else if (m === 'edit') editUp(X, Y, tap, e.type === 'pointercancel');
  else if (m === 'treat' && e.type === 'pointerup') treatUp(X, Y);
  else if (m === 'pet' && tap && hitTest(X, Y, 'res')) petTap('pon');
  else if (m === 'yarn' && ptr.hit && e.type === 'pointerup') yarnFlick();
  ptr.id = null; ptr.hit = null; ptr.furn = null; ptr.used = false;
}
box.addEventListener('pointerup', upHandler);
box.addEventListener('pointercancel', upHandler);

// ---------- pet ----------
let petLog = [];
function petTap(kind) {
  const n = R().needs; petLog = petLog.filter(t => now() - t < 10000); petLog.push(now());
  if (petLog.length >= 5) { bubble('bubble_angry', 2); say(`${nm()}は なですぎて おこった！`); petLog = []; if (ui.mode === 'pet') ui.mode = 'view', render(); walkAway(); return; }
  if (res.pose === 'sleep') { say(`${nm()}は ねたまま しっぽを うごかした。`); return; }
  likeAdd(res.on ? res.on.name : (S.furniture.find(f => !isWall(f) && adjacentTo(f)(...tileOf(res.a, res.b))) || {}).name, 'pet');
  const pd = R().petsToday || (R().petsToday = { date: dayKey(), count: 0 }); if (pd.date !== dayKey()) Object.assign(pd, { date: dayKey(), count: 0 });
  const e = { ...cmd('play').items.find(i => i.action === 'pet').effect }; if (pd.count++ >= 20) delete e.affection; applyEffect(e);
  res.pose = 'happy'; res.wait = 1.5; res.path = []; bubble('bubble_heart', 1.5); dlog('pet'); sfx(kind === 'tail' ? 'mew' : 'purr');
  const rub = kind !== 'tail' && R().affection.level >= 5 && Math.random() < .3;
  say(kind === 'tail' ? `${nm()}は しっぽを さわられて いやそう。` : rub ? `${nm()}が すりすり して きた。` : `なでなで… ${nm()}は めを ほそめている。`);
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
  // べつの ばしょに いる とき：こえは とどく。ねていれば ねたまま（どこに いるかを いう）。くる ときは ドアから はいってきて よってくる
  if (!here()) {
    const where = roomName(R().roomNo);
    if (R().sleeping || res.pose === 'sleep') { say(`${name}は ${where}で ねている。おきたら くるよ。`); return; }
    if (n.play >= 70 || lv >= 3) { res.awayUntil = 0; R().roomNo = S.here; R().sleeping = false; enterAt(); res.wait = 0; bubble('bubble_note', 2);
      goTo((a, b) => b === 7 && a >= 3 && a <= 4 || a === 7 && b >= 3 && b <= 4, () => { res.pose = 'happy'; res.wait = 3; bubble(CH.call_bubble || 'bubble_nya', 2); });
      say(n.play >= 70 ? `${name}が ${where}から はしってきた！` : `${name}が へんじを して、${where}から きた。`); save(); return; }
    if (lv === 2) { say(`${where}から「…」と へんじが した。`); return; }
    say(`${name}は ${where}に いる。きこえて いない みたい。`); return;
  }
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
    if (R().affection.level < 2) { say(`${nm()}は まだ てのひらから たべない（なつき Lv.2 から）`); return; }
    useTreat(); ui.mode = 'view'; render();
    res.path = []; res.pose = 'eat'; res.wait = 2.5; res.job = { treat: null, item: it }; bubble('bubble_heart', 2.5); say(`${nm()}は てのひらから ${it.label}を たべた！`);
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
  say('すばやく ふって わくわくを ためて、ぴたっと とめると とびかかるよ'); render();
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
        else { wd.catches++; dlog('wand'); earn(CMD.coins.wand_catch); wd.miss3 = 0; wd.exc = 2; res.pose = 'catch'; const [x, y] = P(res.a, res.b, 14); fx('fx_impact', x - 8 + (res.flip ? -8 : 8), y - 10, .6, false); say(`つかまえた！ ${nm()}は ごきげん。`); }
        wd.phase = 'land'; wd.landT = .9; renderPanel();
      } };
      say(`いまだ！ ${nm()}が とびかかった！`);
    } else if (wd.exc >= 5 && dist > 2) { const v = 2.2 * dt; res.a += (T.a - res.a) / dist * v; res.b += (T.b - res.b) / dist * v; res.frame += dt; res.pose = stepPose(res.frame, true); }
    else res.pose = wd.exc >= 1 ? (Math.floor(wd.t * 5) % 2 ? 'ready_2' : 'ready_1') : 'idle';
  } else if (wd.phase === 'land') { if ((wd.landT -= dt) <= 0) { wd.phase = 'stalk'; res.pose = 'idle'; } }
  if ((wd.catches >= 5 || wd.left <= 0) && wd.phase !== 'pounce') { wd.phase = 'result'; finishWandEffect(); res.pose = 'happy'; bubble('bubble_note', 3); say(wd.catches ? `つかまえた！ ${nm()}は ごきげん。` : `${nm()}は ちょっと つかれた みたい。`); render(); }
  const mt = document.getElementById('mtip'); if (mt) { const t = wandTip(); if (mt.textContent !== t) mt.textContent = t; }
  const e = document.getElementById('wexc'); if (e) { const v = Math.floor(wd.exc); if (e.dataset.v != v) { e.dataset.v = v; e.innerHTML = `わくわく ${gauge(v, 5, '#F7B23A')}`; } }
}
function wandTip() { return `のこり 0:${String(Math.max(0, Math.ceil(wd.left))).padStart(2, '0')}・${wd.phase === 'sulk' ? 'すねちゃった。すこし まってね' : wd.exc >= 5 ? 'いまだ！ ぴたっと とめて！' : 'すばやく ふって さそおう'}`; }
// せいせきで よい ほうの 変化（たのしい・なつき など）を 0.4〜1 ばいに する。へる もの（ねむけ・おなか）は そのまま。0かいでも すこしは たのしい（ばつは ない）
const perfEff = (e, sc) => { const k = .4 + .6 * clamp(sc || 0, 0, 1), o = {}; for (const [key, v] of Object.entries(e || {})) { const g = gOf(key), good = key === 'affection' ? v > 0 : g ? (g.invert ? -v : v) > 0 : false; o[key] = good ? Math.round(v * k) : v; } return o; };
function finishWandEffect() { wd.eff = perfEff((wd.item && wd.item.effect) || cmd('play').items.find(i => i.action === 'wand').effect, wd.catches / 3); applyEffect(wd.eff); save(); }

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
  if (yr.flicked && d > .7) { const v = 2.4 * dt; res.a += (yr.a - res.a) / d * v; res.b += (yr.b - res.b) / d * v; face(yr.a, yr.b); res.frame += dt; res.pose = stepPose(res.frame, true); }
  else if (yr.flicked) { if (res.pose !== 'catch' && yr.coins < CMD.coins.yarn_max) { yr.coins++; earn(CMD.coins.yarn_catch, `${nm()}が けいとだまを つかまえた！`); } res.pose = 'catch'; face(yr.a, yr.b); if (!moving && Math.random() < dt * .4) { yr.va = rnd(-2, 2); yr.vb = rnd(-2, 2); say(`${nm()}が てで はじきかえした！`); } }
}
function endYarn() {
  const t = [Math.floor(yr.a), Math.floor(yr.b)], f = yr.f, old = { a: f.a, b: f.b }; f.a = t[0]; f.b = t[1];
  if (!fits(f, null)) Object.assign(f, old);
  if (yr.flicked) { applyEffect(cmd('play').items.find(i => i.action === 'yarn').effect); dlog('yarn'); }
  yr.f = null;
}

// ---------- edit (もようがえ) ----------
const ed = { snap: null, drag: null, sel: null, tab: 'all', page: 0, from: null };
const catalogItems = () => Object.entries(M).filter(([n, m]) => (m.kind === 'furniture' || m.kind === 'wall') && (!m.found || (S.found || []).includes(n))).map(([n]) => n); // found：おつかいで みつけてから ならぶ
const roomItems = () => Object.entries(M).filter(([n, m]) => m.kind === 'wallpaper').concat(Object.entries(M).filter(([n, m]) => m.kind === 'flooring')).map(([n]) => n).filter(n => placeOk(n, isYard()));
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
  if (keep) goalDone('edit');
  if (!keep) { const s0 = JSON.parse(ed.snap); S.furniture = s0.furniture; S.room = s0.room; } // やめる：へやを もとに もどす
  ed.sel = null; ed.drag = null; pop.style.display = 'none';
  ui.mode = 'view'; ui.hold = false;
  // resident must not stand inside furniture
  const bl = blockedSet(), [a, b] = tileOf(res.a, res.b);
  if (bl.has(a + ',' + b)) { const p = bfs([a, b], (x, y) => !bl.has(x + ',' + y), true); if (p) { const [x, y] = p[p.length - 1]; res.a = x + .5; res.b = y + .5; } }
  S.treats = S.treats.filter(t => !bl.has(t.a + ',' + t.b) || t.z);
  if (keep) say('もようがえ かんりょう！'); else say(idleMsg());
  if (keep && CH.traits.includes('shy')) { const h = useList('hide')[0]; res.path = []; res.job = null; if (h) useFurniture(h, () => { res.pose = 'sleep'; res.wait = 30; say(`${nm()}は ${M[h.name].label.replace(/（.*$/, '')}に かくれてしまった…`); }); else { res.wait = 30; } shyUntil = now() + 30000; }
  save(); render();
}
// カタログの 1マス。__ で はじまる ものは 家具 では ない マス（へやの いろ）
// カタログの 絵：絵の ある ところ（すきとおって いない ドット）だけを きりだして、ドットが そろう ように 整数ばい（1〜3ばい）。大きい ものは たかさ 32px に おさめる
const bboxMemo = {};
function bboxOf(n) {
  if (bboxMemo[n]) return bboxMemo[n]; const I = IM[n], m = M[n]; if (!I || !I.el || !I.el.naturalWidth) return { x: 0, y: 0, w: m.w, h: m.h };
  const W_ = I.el.naturalWidth, H_ = I.el.naturalHeight, r = m.w / W_; // 画像は 2ばいで 入っている ことが ある：ドットに なおす
  const c = document.createElement('canvas'); c.width = W_; c.height = H_; const x = c.getContext('2d'); x.drawImage(I.el, 0, 0); const d = x.getImageData(0, 0, W_, H_).data;
  let x0 = W_, y0 = H_, x1 = -1, y1 = -1; for (let y = 0; y < H_; y++) for (let X = 0; X < W_; X++) if (d[(y * W_ + X) * 4 + 3] > 20) { if (X < x0) x0 = X; if (X > x1) x1 = X; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return (bboxMemo[n] = { x: 0, y: 0, w: m.w, h: m.h });
  const bx = Math.floor(x0 * r), by = Math.floor(y0 * r); return (bboxMemo[n] = { x: bx, y: by, w: Math.ceil((x1 + 1) * r) - bx, h: Math.ceil((y1 + 1) * r) - by });
}
const thumbK = bb => { const k = Math.min(3, Math.floor(Math.min(56 / bb.w, 32 / bb.h))); return k >= 1 ? k : 32 / bb.h; };
function thumbHtml(n) { const m = M[n], bb = bboxOf(n), k = thumbK(bb); return `<span class="thb" style="width:${bb.w * k}px;height:${bb.h * k}px;background-image:url('${srcOf(n)}');background-size:${m.w * k}px ${m.h * k}px;background-position:${-bb.x * k}px ${-bb.y * k}px" data-k="${k}"></span>`; }
const thumbSize = m => ''; // （前の 名前。テストの ために のこす）
function slotHtml(n) {
  if (n === '__tint_on' || n === '__tint_off') {
    const on = n === '__tint_on', used = !!S.room.tint === on, tp = on ? (curTint() || paletteNow()) : null;
    const sw = on ? ['main', 'sub', 'accent'].map(k => `<i style="background:${tp[k]}"></i>`).join('') : ['main', 'sub', 'accent'].map(k => `<i style="background:${slotRef(k)}"></i>`).join('');
    return `<div class="slot${used ? ' used' : ''}" data-n="${n}">${used ? '<span class="price row nw">つかってる</span>' : ''}<span class="sw">${sw}</span><div class="nm nw" style="font-size:10px">${on ? 'アバターの いろ' : 'もとの いろ'}</div></div>`;
  }
  const rm = isRoomKind(n), used = rm && S.room[roomSlot(n)] === n, th = rm ? M[n].thumb : n;
  return `<div class="slot${used ? ' used' : ''}" data-n="${n}">${used ? '<span class="price row nw">つかってる</span>' : ''}${rm ? `<img src="${srcOf(th)}" style="height:22px;top:13px" alt="">` : thumbHtml(th)}<div class="nm">${fitBox(esc(shortLabel(n).replace(/^.*：/, '')), 12, 10)}</div></div>`;
}
// 「アバターの いろ」に したときの 3色（いまは もとの いろでも サンプルに 出す）
const paletteNow = () => { const t = S.room.tint; S.room.tint = true; tintMemo.k = null; const v = curTint(); S.room.tint = t; tintMemo.k = null; return v; };
function renderCatalog() {
  const own = new Set(Object.values(CH.uses || {}).flat());
  const all = ed.tab === 'room' ? [...(S.room.palette && PAL ? ['__tint_on', '__tint_off'] : []), ...roomItems()]
    : ed.tab === 'order' ? S.custom.map(r => r.name)
    : catalogItems().filter(n => ed.tab === 'all' || (ed.tab === 'own' ? own.has(n) : ed.tab === 'wall' ? M[n].kind === 'wall' : M[n].kind === 'furniture'));
  const pages = Math.max(1, Math.ceil(all.length / 8)); ed.page = clamp(ed.page, 0, pages - 1);
  const tabs = [['all', 'すべて'], ['own', (CH.words && CH.words.own_tab) || 'じぶんよう'], ['furn', 'かぐ'], ['wall', 'かべ'], ['room', 'へや'], ['order', 'オーダー']];
  panel.innerHTML = `<div class="win edp" style="padding:8px 10px">
    <div class="tabs" style="margin:0;flex:none">${tabs.map(([k, l]) => `<button data-act="tab" data-tab="${k}" class="${ed.tab === k ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
    ${!all.length && ed.tab === 'order' ? '<div class="t12 sub" style="margin:6px 0;flex:1">まだ オーダー家具が ないよ。したの「Muse に たのむ」で たのめるよ</div>' : `<div class="cat" style="margin:6px 0">${all.slice(ed.page * 8, ed.page * 8 + 8).map(slotHtml).join('')}</div>`}
    <div class="row" style="gap:6px;flex:none"><button class="pg" data-act="pg" data-d="-1" aria-label="まえの ページ" ${ed.page ? '' : 'disabled'}>◀</button><button class="win btn" data-act="order" style="flex:1;padding:0 6px"><span class="row t16 nw" style="gap:4px;min-width:0">${ic('icon_letter', 's')}${fitBox('Muse に たのむ', 16, 11)}</span></button><button class="win btn" data-act="edit-done" style="flex:1;padding:0 6px"><span class="row t16 nw" style="gap:4px;min-width:0">${ic('icon_check', 's')}${fitBox('かんりょう', 16, 12)}</span></button><button class="pg" data-act="pg" data-d="1" aria-label="つぎの ページ" ${ed.page < pages - 1 ? '' : 'disabled'}>▶</button></div></div>`;
}
// へやの いろ：アバターの いろ ⇄ もとの いろ（ただ。「やめる」で もどる）
function setTint(on) { if (!!S.room.tint === on) return; S.room = { ...S.room, tint: on }; tintMemo.k = null; renderCatalog(); say(on ? 'かぐの さしいろを アバターの いろに した。' : 'かぐを もとの いろに もどした。'); }

// ---------- Muse に たのむ（もようがえの ボタン）：Muse に たのむ だけ。家具は えらばない（とどいたら もようがえの オーダーに ならぶ）----------
function previewSrc(r) { const tp = curTint(), cv = window.MusePixel.draw(r, k => tp ? tp[k] : slotRef(k)); return { src: cv.canvas(2).toDataURL(), w: cv.w, h: cv.h }; }
function openOrder() {
  const th = THEMES && S.theme && THEMES.themes.find(t => t.id === S.theme), idea = th && th.orders && th.orders[0] ? th.orders[0].idea : 'まどべの 本だな', full = S.custom.length >= CUSTOM_MAX;
  openOv(`<div class="win" id="orderReq" style="display:flex;flex-direction:column;gap:6px;max-height:100%;overflow:auto">
      <div class="row t24 nw" style="gap:8px">${ic('icon_letter')}Muse に たのむ</div>
      <div style="border-top:2px dashed #C9A57A"></div>
      <div class="t16 nw">どんな かぐが ほしい？</div>
      <div class="row" style="gap:6px"><input id="reqIn" class="input" maxlength="${INBOX().text_max}" placeholder="れい：${esc(idea)}" style="flex:1;min-width:0;font-size:16px"${full ? ' disabled' : ''}><button class="win hot btn" data-act="req-furn" style="flex:none;width:auto;min-height:40px;padding:0 12px"${full ? ' disabled' : ''}><span class="t16 nw">▶ たのむ</span></button></div>
      <div class="t12 sub">${full ? `オーダー家具は ${CUSTOM_MAX}こ までだよ。いらない ものを しまってね` : `Muse が 見に きたら レシピを とどけるよ（ふだんは ${inEvery()} ごと。${inHint}）。とどいたら もようがえの「オーダー」に ならぶよ`}</div>
      ${reqList('furniture')}
      <div id="reqUpd" style="display:flex;flex-direction:column;gap:6px">${reqUpdHtml()}</div>
      <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'modal');
}
// catalog → room drag
panel.addEventListener('pointerdown', e => {
  const s = e.target.closest('.slot'); if (!s || ui.mode !== 'edit') return;
  e.preventDefault(); s.setPointerCapture(e.pointerId);
  const n = s.dataset.n, st = { x0: e.clientX, y0: e.clientY, moved: false };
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
      const f = { id: 'f' + now(), name: n, a: 0, b: 0, z: isWall({ name: n }) ? wallZ(M[n], ((M[n].mount || [30, 60])[0] + (M[n].mount || [30, 60])[1]) / 2) : 0, dir: 'right' };
      const order = []; for (let r = 0; r < 8; r++) for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) if (Math.max(Math.abs(a - 3), Math.abs(b - 3)) === r) order.push([a, b]);
      const wallSpots = []; if (isWall(f)) for (const L of [false, true]) for (let c = 0; c + wallCols(M[n]) <= 8; c++) wallSpots.push([L, c]);
      const spot = isWall(f) ? wallSpots.find(([L, c]) => { f.dir = L ? 'left' : 'right'; wallAt(f, c); return fits(f, null); }) : order.find(([a, b]) => { f.a = a; f.b = b; return fits(f, null); });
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
    const m = M[f.name], n = wallCols(m), L = X < 129, col = clamp(snap((L ? 129 - X : X - 129) / 16 - n / 2), 0, 8 - n);
    f.dir = L ? 'left' : 'right'; wallAt(f, col); const p = L ? f.b : f.a; f.z = wallZ(m, 81 + p * 8 - Y + m.H / 2); return;
  }
  const [a, b] = floorAt(X, Y); f.a = snap(a - ed.drag.offA); f.b = snap(b - ed.drag.offB);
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
  const mt = isWall(f) && M[f.name].mount, ud = mt && mt[0] !== mt[1] ? `<button data-act="zup" aria-label="うえへ"><span class="t16">▲</span></button><button data-act="zdown" aria-label="したへ"><span class="t16">▼</span></button>` : '';
  pop.innerHTML = `${ud}<button data-act="rot" aria-label="まわす">${ic('icon_rotate')}</button><button data-act="del" aria-label="けす">${ic('icon_trash')}</button><button data-act="ok" aria-label="きめる">${ic('icon_check')}</button>`;
  pop.style.display = 'flex'; placePop();
}
function placePop() {
  const f = ed.sel; if (!f) return; const [fa, fb] = footOf(f), [x, y] = P(f.a + fa / 2, f.b + fb / 2, M[f.name].H + 10);
  const r = stage.getBoundingClientRect(), b = box.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = clamp(r.left - b.left + x * scale - w / 2, 0, b.width - w) + 'px'; pop.style.top = clamp(r.top - b.top + y * scale - h - 4, 0, b.height - h) + 'px';
}
// 壁かけの 高さを 1だん（WALL_ROW ドット）ずつ。ほかの 壁かけに かさなる ときは その さきへ とぶ
function liftSel(d) {
  const f = ed.sel; if (!f || !isWall(f)) return; const m = M[f.name], z0 = f.z || 0; let z = z0;
  for (let i = 0; i < 40; i++) { const nz = wallZ(m, z + d * WALL_ROW); if (nz === z) break; z = nz; f.z = z; if (fits(f, null)) { placePop(); return; } }
  f.z = z0; say(d > 0 ? 'これより うえには おけないよ' : 'これより したには おけないよ');
}
function rotateSel() {
  const f = ed.sel; if (!f) return; const a0 = f.a, b0 = f.b;
  if (isWall(f)) { // 壁かけの「まわす」は 反対の壁へ うつす
    const d0 = f.dir, z0 = f.z; f.dir = d0 === 'left' ? 'right' : 'left'; f.a = b0; f.b = a0;
    if (!fits(f, null)) { Object.assign(f, { a: a0, b: b0, dir: d0, z: z0 }); say(isYard() ? 'そとは いえの かべ だけに かけられるよ' : 'むこうの かべには おけないよ'); } placePop(); return;
  }
  f.dir = f.dir === 'left' ? 'right' : 'left';
  const near = [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1]].find(([da, db]) => { f.a = a0 + da; f.b = b0 + db; return fits(f, null); });
  if (!near) { f.a = a0; f.b = b0; f.dir = f.dir === 'left' ? 'right' : 'left'; say('ここでは まわせないよ'); }
  placePop();
}
function deleteSel() { const f = ed.sel; if (!f) return; S.furniture = S.furniture.filter(x => x !== f); selectF(null); renderCatalog(); say(`${shortLabel(f.name)}を しまった。`); }

// ---------- overlays: 04 status, 05 setup, camera ----------
// ovAt：ウィンドウを 開いた 時刻、downAt：さいごに ゆびが ふれた 時刻。ウィンドウを 開く まえに はじまった タップの クリックは、開いた ウィンドウの ボタンに あてない（ゆびを はなした ところの ボタンが かってに おされない ように）
let ovAt = 0, downAt = 0;
document.addEventListener('pointerdown', () => { downAt = performance.now(); }, true);
function openOv(html, cls = '') { const fresh_ = !ov.classList.contains('on'); ov.className = 'on ' + cls; ov.innerHTML = html; if (fresh_) ovAt = performance.now(); }
// モーダル（cls に modal）：ウィンドウの そと（うすぐらい ところ）を タップすると とじる。おした ところと はなした ところが どちらも そとの ときだけ
let ovBg = false;
ov.addEventListener('pointerdown', e => { ovBg = e.target === ov && performance.now() - ovAt > 150; });
ov.addEventListener('click', e => { const bg = ovBg; ovBg = false; if (bg && e.target === ov && ov.classList.contains('modal')) closeOv(); });
function closeOv() { ov.className = ''; ov.innerHTML = ''; ov.style.paddingTop = ''; if (ui.mode === 'camera') { ui.mode = 'view'; render(); } }
const STW = 128; // 04 の ゲージの はば（なつき Lv. の 文字が 入るように 5本 そろえる）
function openStatus() {
  const n = R().needs, a = R().affection, v = (CH.variants || []).find(x => x.id === R().variant);
  const bar = g => { const p = gVal(g), low = gLow(p), c = low ? LOW_COLOR : g.color; return `<div class="row t16" style="justify-content:space-between;gap:6px">${ic(g.icon)}<span style="flex:1" class="nw${low ? ' low' : ''}">${esc(g.label)}</span>${pbar(p, STW, c, 'big' + (low ? ' lo' : ''))}<span class="t12" style="width:34px;text-align:right">${p}%</span></div>`; };
  const mood = n.hunger < 30 ? 'おなかが すいている。「ごはん」を あげよう' : n.sleepy >= 70 ? 'ねむたい きぶん。そっと しておこう' : n.play >= 70 ? 'いまは あそびたい きぶん。<br>「あそぶ」で ねこじゃらしを ふってあげよう！' : n.pet >= 80 ? 'なでてほしい きぶん' : 'のんびり した きぶん';
  const face = poseImg('idle');
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px;max-height:100%;overflow:auto">
    <div class="row" style="gap:14px"><div style="width:76px;height:60px;background:#F2E0BC;border:2px solid #C9A57A;overflow:hidden;flex:none;position:relative"><img src="${resSrc(face)}" style="position:absolute;left:4px;top:4px;width:68px;height:52px;image-rendering:pixelated" alt=""></div>
    <div style="min-width:0"><div class="t24 nw" id="stName">${esc(nm())}</div><div class="t12 sub nw">${esc(CH.species)}・${esc(v ? v.label : '')}</div><div class="row t16 nw" id="stCoins" style="gap:4px">${ic(CMD.coins.icon, 's')}${W().coins}</div></div></div>
    <div style="border-top:2px dashed #C9A57A"></div>
    ${CMD.gauges.items.map(bar).join('')}
    <div class="win mood t12" style="padding:8px 12px">${mood}</div>
    ${favName() ? `<div class="row t12 nw" id="stFav" style="gap:4px">${ic('icon_heart', 'xs')}すきな ばしょ：${esc(shortName(favName()))}</div>` : ''}
    ${affBlock()}
    <button class="win btn" data-act="diary"><span class="row t12 nw">${ic('icon_diary', 's')}にっき</span></button>
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'modal');
  fitText(document.getElementById('stName'), 24, 14);
}
// ---------- せってい：おと・BGM・へやの ID・バージョン・アップデート（コマンドの「せってい」） ----------
const RELEASE_URL = 'https://raw.githubusercontent.com/yk-mura/muse-room/main/release.json';
let VER = null, upd = '', updRebuild = ''; // updRebuild：しらべて 見つかった 作り直しの バージョン（Muse に たのむ ボタンを 出す） // VER：しさくばんの もとに なった 公開版（data/version.json）。upd：アップデートを しらべた けっか
const curVer = () => S.space.dataVersion !== 'proto' ? S.space.dataVersion : VER && VER.version;
const verText = () => S.space.dataVersion !== 'proto' ? S.space.dataVersion : VER ? `${VER.version}＋かいはつちゅう${VER.commit ? `（${VER.commit}）` : ''}` : 'しさくばん';
const vnum = v => String(v || '').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = vnum(a), y = vnum(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const sndBtn = k => `<button class="win btn${S.settings[k] ? ' hot' : ''}" data-act="snd" data-k="${k}" aria-pressed="${!!S.settings[k]}" style="flex:1"><span class="row t16 nw">${ic(S.settings[k] ? 'icon_sound' : 'icon_mute', 's')}${k === 'sound' ? 'おと' : 'BGM'}　${S.settings[k] ? 'オン' : 'オフ'}</span></button>`;
const setRow = (label, id, v) => `<div class="row" style="justify-content:space-between;gap:10px;min-width:0"><span class="t12 sub nw" style="flex:none">${label}</span><span class="t16 nw" id="${id}" style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(v)}</span></div>`;
function openSettings() {
  openOv(`<div class="win" id="settings" style="display:flex;flex-direction:column;gap:10px;max-height:100%;overflow:auto">
    <div class="row t24 nw" style="gap:8px">${ic('icon_gear')}せってい</div>
    <div style="border-top:2px dashed #C9A57A"></div>
    <div class="row" style="gap:6px">${sndBtn('sound')}${sndBtn('bgm')}</div>
    <div style="border-top:2px dashed #C9A57A"></div>
    <div class="t12 sub">へやの ならびと なまえ（◀ ▶ で へやの バーの ならびが かわるよ。上から じゅんに ひだりから）</div>
    <div id="roomOrder" style="display:flex;flex-direction:column;gap:4px">${S.roomOrder.map((i, k) => `<div class="row" data-room="${i}" style="gap:4px;min-width:0">
      <button class="win btn rmv" data-act="room-up" data-i="${i}" aria-label="${esc(roomName(i))}を ひだりへ"${k === 0 ? ' disabled' : ''}><span class="t16">◀</span></button>
      <button class="win btn rmv" data-act="room-down" data-i="${i}" aria-label="${esc(roomName(i))}を みぎへ"${k === S.roomOrder.length - 1 ? ' disabled' : ''}><span class="t16">▶</span></button>
      <span class="t16 nw" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;padding-left:4px">${esc(roomName(i))}</span>
      <button class="win btn" data-act="room-rename" data-i="${i}" style="width:auto;flex:none;padding:0 10px;min-height:40px"><span class="row t12 nw">${ic('icon_pen', 's')}なまえ</span></button></div>`).join('')}</div>
    <div class="t12" id="roomMsg" aria-live="polite" style="min-height:15px"></div>
    <div style="border-top:2px dashed #C9A57A"></div>
    ${setRow('へやの ID', 'setId', S.roomId)}
    ${setRow('バージョン', 'setVer', verText())}
    <button class="win btn" data-act="upd-check"><span class="row t16 nw">${ic('icon_rotate', 's')}アップデートを しらべる</span></button>
    <div class="t12" id="updMsg" aria-live="polite" style="min-height:30px;line-height:15px">${esc(upd)}</div>
    <div id="reqUpd" style="display:flex;flex-direction:column;gap:6px">${reqUpdHtml()}</div>
    ${DEBUG ? `<button class="win btn" data-act="debug"><span class="row t12 nw">デバッグ（しさくばん だけ）</span></button>` : ''}
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'modal');
}
// release.json を すぐ 読む（「9-1」と おなじ くらべかた）。しさくばんは 適用せず、けっかを 出す だけ
const reqUpdHtml = () => (updRebuild ? `<button class="win hot btn" data-act="req-upd"><span class="row t16 nw">${ic('icon_pen', 's')}Muse に さいしんを たのむ</span></button><div class="t12 sub">Muse が 見に きたら さいしんに するよ（ふだんは ${inEvery()} ごと。${inHint}）</div>` : '') + reqList('update', 1);
async function checkUpdate() {
  const show = t => { upd = t; const el = document.getElementById('updMsg'); if (el) el.textContent = t; };
  show('しらべています…');
  try {
    const r = await fetch(RELEASE_URL + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0;
    const j = await r.json(); if (!j || typeof j.version !== 'string' || !/^v\d+\.\d+\.\d+$/.test(j.version)) throw 0;
    const cur = curVer();
    if (cur && !newer(j.version, cur)) return show(`さいしんです（${j.version}）`);
    updRebuild = j.update === 'data' && j.schemaVersion === S.schemaVersion ? '' : j.version; const ru = document.getElementById('reqUpd'); if (ru) ru.innerHTML = reqUpdHtml();
    show(j.update === 'data' && j.schemaVersion === S.schemaVersion ? `あたらしい データ ${j.version} が あります。${S.space.dataVersion === 'proto' ? '（しさくばんでは アップデートしない）' : 'アップデートします'}` : `あたらしい バージョン ${j.version} が あります。Muse に『スペースを さいしんに して』と たのんでね`);
  } catch (e) { show('いまは しらべられませんでした。あとで もういちど ためしてね'); }
}
// ---------- 伝言板（Muse への たのみ。MUSE.md「8-2」） ----------
// 書けるのは この スペースの「▶ たのむ」「Muse に さいしんを たのむ」ボタン だけ（reqAdd）。カード・おきゃくさん・data 更新からは 書かない
const INBOX = () => Object.assign({ max: 50, text_max: 40, watch: { release_min: 5, inbox_min: 180 } }, CMD.inbox || {});
// 監視の 間かくの ことば（60の ばいすうは「◯じかん」）
const inEvery = () => { const m = INBOX().watch.inbox_min; return m >= 60 && m % 60 === 0 ? `${m / 60}じかん` : `${m}ぷん`; };
const inHint = 'いそぐ ときは チャットで Muse に「たのみを 見て」と いってね';
const REQ_TYPES = ['update', 'furniture'];
let inboxDirty = true;
function cleanInbox() {
  const I = INBOX(), ok = x => x && typeof x === 'object' && /^req_[a-z0-9]{6,16}$/.test(x.id) && REQ_TYPES.includes(x.type) && ['new', 'done', 'failed'].includes(x.status) && typeof x.day === 'string' && (x.type !== 'furniture' || (typeof x.text === 'string' && x.text.length >= 1 && x.text.length <= I.text_max));
  const L = (Array.isArray(S.space.inbox) ? S.space.inbox : []).filter(ok).map(x => ({ id: x.id, type: x.type, ...(x.type === 'furniture' ? { text: x.text } : {}), at: String(x.at || ''), day: x.day, status: x.status, ...(x.status === 'failed' ? { reason: String(x.reason || 'できなかった').slice(0, 60) } : {}), ...(x.status === 'done' && typeof x.name === 'string' ? { name: x.name } : {}), ...(x.seen ? { seen: true } : {}) }));
  while (L.length > I.max) { const i = L.findIndex(x => x.status !== 'new'); L.splice(i >= 0 ? i : 0, 1); }
  S.space.inbox = L;
}
function reqAdd(type, text) {
  const I = INBOX();
  if (!REQ_TYPES.includes(type)) return { ok: false, reason: 'その たのみは できないよ' };
  if (type === 'furniture') { text = String(text || '').replace(/[\u0000-\u001f]/g, ' ').trim(); if (!text) return { ok: false, reason: 'ほしい 家具を かいてね' }; if ([...text].length > I.text_max) return { ok: false, reason: `${I.text_max}もじ までだよ` }; }
  if (type === 'update' && S.space.inbox.some(x => x.type === 'update' && x.status === 'new')) return { ok: false, reason: 'もう たのんであるよ' };
  const id = 'req_' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  S.space.inbox.push({ id, type, ...(type === 'furniture' ? { text } : {}), at: new Date(now()).toISOString(), day: dayKey(), status: 'new' }); cleanInbox(); save();
  return { ok: true, id };
}
// Muse（エージェント）が よぶ API：まだの たのみを 古い じゅんに
const readInbox = () => S.space.inbox.filter(x => x.status === 'new').map(x => ({ id: x.id, type: x.type, ...(x.text ? { text: x.text } : {}), at: x.at }));
// Muse（エージェント）が よぶ API：けっかを 書きもどす。{ ok: true, name? } か { ok: false, reason }
function finishRequest(id, result) {
  const x = S.space.inbox.find(r => r.id === id); if (!x) return { ok: false, reason: 'その たのみは ないよ' };
  if (x.status !== 'new') return { ok: false, reason: 'もう おわっているよ' };
  const r = result || {};
  if (r.ok) { if (x.type === 'furniture' && !(typeof r.name === 'string' && S.custom.some(c => c.name === r.name))) return { ok: false, reason: 'さきに receiveFurniture で 家具を とどけてね' }; x.status = 'done'; if (r.name) x.name = r.name; }
  else { x.status = 'failed'; x.reason = String(r.reason || 'できなかった').slice(0, 60); }
  inboxDirty = true; save(); return { ok: true };
}
const reqLabel = x => x.type === 'update' ? 'さいしんに して' : `家具「${x.text}」`;
const reqState = x => x.status === 'new' ? 'まち' : x.status === 'done' ? 'できた' : `できなかった（${x.reason}）`;
const reqList = (type, n = 3) => { const L = S.space.inbox.filter(x => !type || x.type === type).slice(-n).reverse(); return L.length ? `<div class="t12" id="reqList" style="display:flex;flex-direction:column;gap:2px">${L.map(x => `<div class="row nw" style="justify-content:space-between;gap:6px;min-width:0"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(reqLabel(x))}</span><span class="${x.status === 'new' ? 'sub' : ''}" style="flex:none;max-width:55%;overflow:hidden;text-overflow:ellipsis">${esc(reqState(x))}</span></div>`).join('')}</div>` : ''; };
// けっかが もどったら 01 で 1つずつ しらせる（ほかの 画面の ときは まつ）
function inboxTick() {
  if (!inboxDirty || ui.mode !== 'view') return;
  const x = S.space.inbox.find(r => r.status !== 'new' && !r.seen); if (!x) { inboxDirty = false; return; }
  x.seen = true; save();
  const t = x.type === 'furniture' ? (x.status === 'done' ? `たのんだ 家具が とどいた！「${x.name ? shortLabel(x.name) : x.text}」は もようがえの オーダーに あるよ` : `たのんだ 家具「${x.text}」は できなかった：${x.reason}`)
    : (x.status === 'done' ? 'Muse が スペースを さいしんに したよ' : `さいしんに できなかった：${x.reason}`);
  say(t); return t;
}
function showSetup() {
  ui.mode = 'setup';
  const vs = CH.variants || [], img = poseImg('idle'), avs = SAMPLE_AV(), cur = R().avatar.sample || (avs[0] && avs[0].id);
  openOv(`<div class="win" style="text-align:center"><div class="t24 nw">アバターが ひっこしてきた！</div><div class="t12 sub nw" id="spName">きょうから ここは「${esc(spaceName())}」</div><div class="t12 nw" id="thMsg">${esc(themeMsg() || 'へやを よういしたよ')}</div></div>
    ${avs.length ? `<div class="win"><div class="t12 sub">アバター（しさくばんの サンプル。すがたは マヌの まま）</div><div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${avs.map(v => `<button class="win avb ${v.id === cur ? 'hot' : ''}" data-act="avatar" data-v="${v.id}"><span class="sw">${v.palette.map(c => `<i style="background:${c}"></i>`).join('')}</span>${v.id === cur ? '▶' : ''}${esc(v.label)}</button>`).join('')}</div></div>` : ''}
    <div style="flex:1;min-height:90px;display:flex;align-items:center;justify-content:center"><img src="${resSrc(img)}" style="height:min(104px,100%);aspect-ratio:68/52;image-rendering:pixelated" alt=""></div>
    <div class="win"><div class="row" style="justify-content:space-between"><label style="flex:1;min-width:0"><span class="t12 sub">なまえ</span><input id="nameIn" class="input" maxlength="10" value="${esc(R().name)}"></label>
      <button class="row t12" data-act="redraw" style="border:2px solid #C9A57A;padding:6px 8px;background:#FFF8E8;min-height:40px;flex:none">${ic('icon_rotate', 's')}つくりなおす</button></div></div>
    ${vs.length ? `<div class="win"><div class="t12 sub">いろちがい</div><div class="row" style="gap:6px;margin-top:6px">${vs.map(v => `<button class="win coat ${v.id === R().variant ? 'hot' : ''}" data-act="coat" data-v="${v.id}"><img src="${IM[v.preview].src}" alt="">${v.id === R().variant ? '▶' : ''}${esc(v.label)}</button>`).join('')}</div></div>` : ''}
    <button class="win hot btn" data-act="setup-done"><span class="t24 nw">▶ いっしょに くらす</span></button>`, 'light');
  const inp = $('#nameIn'); inp.addEventListener('input', () => { R().name = inp.value.trim() || 'マヌ'; R().avatar.name = R().name; $('#spName').textContent = `きょうから ここは「${spaceName()}」`; });
}
// しさくばん：サンプルの アバターを えらぶと、その アバターの テーマ・いろで へやを 作りなおす（05 の あいだ だけ）
function pickSampleAvatar(id) {
  const v = SAMPLE_AV().find(x => x.id === id); if (!v) return;
  R().avatar = { source: 'sample', name: v.name, description: v.description, fingerprint: 'sample:' + v.id, palette: v.palette.slice(), sample: v.id };
  R().name = v.name; setupRoom(); res.a = 3.5; res.b = 3.5; showSetup();
}
function finishSetup() { S.setupDone = true; seedSeen(); W().dailyDate = dayKey(); closeOv(); ui.mode = 'view'; document.title = spaceName(); save(); const t = themeMsg(); say(`${nm()}が ひっこしてきた！${t ? ' ' + t : ''}`); render(); }
// camera（しゃしん：かざりの わく・スタンプ・日づけ。とったら アルバムに のこる）
let camAct = null, photoUrl = null, camBase = null;
const cam = { frame: 'none', stamp: null, stamps: [] };
const FRAMES = [['none', 'なし'], ['wood', 'き'], ['flower', 'はな'], ['star', 'ほし']], STAMPS = ['icon_heart', 'icon_star', 'icon_paw', 'bubble_note'];
function openCamera(act) {
  camAct = act; ui.mode = 'camera'; Object.assign(cam, { frame: 'none', stamp: null, stamps: [] });
  openOv(`<div class="t12" style="text-align:center;color:#FFF4DC">しゃしん：${act === 'photo_save' ? 'ほぞん' : 'シェア'}</div>
    <div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center"><img id="camPrev" style="max-width:100%;max-height:100%;image-rendering:pixelated;touch-action:none" alt=""></div>
    <div id="camTools"></div>
    <div class="row" style="justify-content:space-between;padding:0 10px"><button data-act="close-ov" class="row t16" style="color:#FFF4DC;min-height:44px">${ic('icon_close', 's')}やめる</button>
    <button data-act="shoot" aria-label="シャッター" style="width:72px;height:72px;border-radius:50%;background:#FFF4DC;border:5px solid #3A2820;box-shadow:inset 0 0 0 5px #F08F76"></button><span style="width:80px"></span></div>`, 'photo');
  camTools();
  snapshot(true).then(c => { camBase = c; camRedraw(); });
  $('#camPrev').addEventListener('pointerdown', e => { // スタンプを えらんで いたら、タップした ところに おす
    if (!cam.stamp) return; const r = e.target.getBoundingClientRect(); cam.stamps.push({ n: cam.stamp, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }); camRedraw();
  });
}
function camTools() {
  const el = $('#camTools'); if (!el) return;
  el.innerHTML = `<div class="row" style="gap:4px;justify-content:center;flex-wrap:wrap"><span class="t12" style="color:#E8C48E">わく</span>${FRAMES.map(([k, l]) => `<button class="chip${cam.frame === k ? ' on' : ''}" data-act="cam-frame" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="row" style="gap:4px;justify-content:center;margin-top:4px"><span class="t12" style="color:#E8C48E">スタンプ</span>${STAMPS.map(n => `<button class="chip${cam.stamp === n ? ' on' : ''}" data-act="cam-stamp" data-v="${n}" aria-label="スタンプ"><img src="${IM[n].src}" style="height:16px;image-rendering:pixelated;vertical-align:middle" alt=""></button>`).join('')}<button class="chip" data-act="cam-clear">けす</button></div>
    <div class="t12" style="text-align:center;color:#E8C48E;margin-top:2px">${cam.stamp ? 'しゃしんを タップすると スタンプを おせる' : 'ボタンや ゲージは うつらない'}</div>`;
}
function camRedraw() { if (!camBase) return; const u = compose(camBase); const i = $('#camPrev'); if (i) i.src = u; camTools(); }
// わく（ドットの もよう）と スタンプを かさねる
function compose(base) {
  const c = document.createElement('canvas'); c.width = base.width; c.height = base.height; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(base, 0, 0);
  const W = c.width, H = c.height - 40, px = (X, Y, col, s = 2) => { x.fillStyle = col; x.fillRect(X, Y, s, s); };
  if (cam.frame !== 'none') {
    const B = 16, F = { wood: ['#C98E58', '#8E5E3A'], flower: ['#FFF2D6', '#E8C48E'], star: ['#3A2C4E', '#6E5C8E'] }[cam.frame];
    x.fillStyle = F[0]; x.fillRect(0, 0, W, B); x.fillRect(0, H - B, W, B); x.fillRect(0, 0, B, H); x.fillRect(W - B, 0, B, H);
    x.fillStyle = F[1]; x.fillRect(B - 2, B - 2, W - 2 * B + 4, 2); x.fillRect(B - 2, H - B, W - 2 * B + 4, 2); x.fillRect(B - 2, B - 2, 2, H - 2 * B + 4); x.fillRect(W - B, B - 2, 2, H - 2 * B + 4);
    const deco = (X, Y) => {
      if (cam.frame === 'wood') { px(X, Y, '#8E5E3A', 4); px(X, Y, '#E3B57E'); }
      if (cam.frame === 'flower') { [[0, -3], [3, 0], [0, 3], [-3, 0]].forEach(([a, b]) => px(X + a * 2 - 2, Y + b * 2 - 2, '#F2A7A0', 4)); px(X - 2, Y - 2, '#F7D06A', 4); }
      if (cam.frame === 'star') { px(X - 1, Y - 5, '#F7D06A', 2); px(X - 5, Y - 1, '#F7D06A', 2); px(X + 3, Y - 1, '#F7D06A', 2); px(X - 1, Y + 3, '#F7D06A', 2); px(X - 3, Y - 3, '#FFF1B8', 6); }
    };
    for (let X = 24; X < W - 16; X += 48) { deco(X, 8); deco(X, H - 8); }
    for (let Y = 56; Y < H - 40; Y += 48) { deco(8, Y); deco(W - 8, Y); }
  }
  for (const st of cam.stamps) { const el = IM[st.n] && IM[st.n].el; if (!el) continue; const w = el.naturalWidth * 2, h = el.naturalHeight * 2; x.drawImage(el, Math.round(st.x * c.width - w / 2), Math.round(st.y * c.height - h / 2), w, h); }
  return c.toDataURL('image/png');
}
async function snapshot(asCanvas) {
  const c = document.createElement('canvas'); c.width = 516; c.height = 432 + 40; const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.fillStyle = '#F2E0BC'; x.fillRect(0, 0, c.width, c.height);
  for (const d of draws) {
    if (['grid', 'ghost', 'wand', 'hand', 'shadow'].includes(d.key) || d.key.startsWith('tile') || d.key.startsWith('sp')) continue;
    const el = els.get(d.key); if (!el || !el.complete || !el.naturalWidth) continue; // とどかなかった 絵は とばす
    const w = (d.w || M[d.n].w) * 2, h = (d.h || M[d.n].h) * 2;
    x.save(); x.globalAlpha = d.op ?? 1; if (d.blend) x.globalCompositeOperation = d.blend; if (d.flip) { x.translate(d.x * 2 + w, d.y * 2); x.scale(-1, 1); x.drawImage(el, 0, 0, w, h); } else x.drawImage(el, d.x * 2, d.y * 2, w, h); x.restore();
  }
  x.filter = 'none'; x.fillStyle = '#3A2820'; x.font = '20px Dot'; const d = new Date(), wx = weather();
  x.fillText(`${spaceName()}　${d.getMonth() + 1}/${d.getDate()} ${band()}${wx && wx.id !== 'sunny' ? '・' + wx.label : ''} ${hhmm()}`, 16, 432 + 28);
  return asCanvas ? c : c.toDataURL('image/png');
}
async function shoot() {
  photoUrl = camBase ? compose(camBase) : await snapshot(); sfx('shutter');
  if (W().photoDate !== dayKey()) { W().photoDate = dayKey(); earn(CMD.coins.photo.amount, 'きょう はじめての しゃしん！'); }
  addAlbum(photoUrl); dlog('photo');
  const share = camAct === 'photo_share';
  openOv(`<div class="card"><img src="${photoUrl}" alt="しゃしん"></div>
    <div class="win t12">${share ? 'シェアの がめんを ひらきます。ひらかないときは しゃしんを ながおしして ほぞんしてね' : 'しゃしんを ながおしして ほぞんしてね（しさくばんは ダウンロードできない ばあいが あります）'}。アルバムにも のこしたよ</div>
    <div class="row" style="gap:8px">${share ? `<button class="win hot btn" data-act="share-now"><span class="row t16">${ic('icon_share', 's')}シェア</span></button>` : `<a class="win hot btn" href="${photoUrl}" download="${esc(spaceName())}.png" style="text-decoration:none;color:#fff"><span class="row t16">${ic('icon_save', 's')}ほぞん</span></a>`}
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'photo');
  if (share) sharePhoto();
}
async function sharePhoto() {
  try { const b = await (await fetch(photoUrl)).blob(); const file = new File([b], 'room.png', { type: 'image/png' }); await navigator.share({ files: [file], title: spaceName() }); }
  catch (e) { toast('この がめんでは シェアできない'); }
}

// ---------- 天気と きせつ（data/seasons.json）：天気は 1日ごとに きまる（日づけと へやIDで くじ。おなじ日は おなじ 天気） ----------
let wxOverride = null, monthOverride = null; const wxMemo = { k: null, v: null };
const monthNow = () => monthOverride || new Date(now() - 4 * 3600e3).getMonth() + 1;
const hashStr = t => { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function weather() {
  if (!SEA || !S) return null;
  const k = dayKey() + '|' + monthNow() + '|' + wxOverride; if (wxMemo.k === k) return wxMemo.v;
  let id = wxOverride;
  if (!id) { const mo = SEA.months[monthNow()] || {}, ch = SEA.chance[mo.season] || { sunny: 100 }; let r = hashStr(dayKey() + S.roomId) % 100; id = 'sunny'; for (const [w, v] of Object.entries(ch)) { if (r < v) { id = w; break; } r -= v; } }
  wxMemo.k = k; wxMemo.v = SEA.weather.find(w => w.id === id) || SEA.weather[0]; return wxMemo.v;
}
const decoNow = () => SEA && (SEA.months[monthNow()] || {}).deco;
const topIcon = () => { const wx = weather(); return wx && wx.id !== 'sunny' ? wx.icon : band() === 'よる' ? 'icon_moon' : 'icon_sun'; };
const winTops = {};
function winTop(n) { if (winTops[n] !== undefined) return winTops[n]; const I = IM[n], m = M[n], cx = Math.floor(m.w / 2); let y = 0; if (I && I.mask) while (y < m.h && !I.mask[y * m.w + cx]) y++; return (winTops[n] = y); }

// ---------- にっき（S.diary：日ごとの できごとの かず。14日ぶん） ----------
const DIARY_DAYS = 14;
const dkDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
function dlog(k, v) {
  if (k === 'pet' || k === 'treat') goalDone(k);
  if (!S || !S.diary) return; const D = S.diary, t = dayKey(), day = D[t] || (D[t] = {});
  const wx = weather(); if (wx && !day.wx) day.wx = wx.id;
  if (v === undefined) day[k] = (day[k] || 0) + 1; else { const a = Array.isArray(day[k]) ? day[k] : (day[k] = []); if (!a.includes(v)) a.push(v); }
  const ks = Object.keys(D).sort((p, q) => dkDate(p) - dkDate(q)); while (ks.length > DIARY_DAYS) delete D[ks.shift()];
}
const DIARY_WORDS = { newf: a => `あたらしい ${a.join('・')}を しらべた`, eat: n => `ごはんを ${n}かい たべた`, treat: n => `おやつを ${n}こ もらった`, pet: n => `${n}かい なでてもらった`, wand: n => `ねこじゃらしを ${n}かい つかまえた`, yarn: () => 'けいとだまで あそんだ', sleep: n => `${n}かい ねた`, photo: () => 'しゃしんを とってもらった', water: () => 'はなに みずを もらった', bloom: () => 'はなが さいた！', pick: () => 'はなを つんだ' };
function diaryLine(k) {
  const d = S.diary[k]; if (!d) return '';
  const out = [];
  for (const [key, f] of Object.entries(DIARY_WORDS)) if (d[key]) out.push(f(d[key]));
  for (const fk of Array.isArray(d.fun) ? d.fun : []) { const fu = CH.fun && CH.fun[fk]; if (fu && fu.diary) out.push(fu.diary); }
  if (Array.isArray(d.wear) && d.wear.length) out.push(`${d.wear.map(n => M[n] ? M[n].label : n).join('・')}を つけた`);
  if (Array.isArray(d.visit) && d.visit.length) out.push(`${d.visit.join('・')}が あそびに きた`);
  if (Array.isArray(d.level) && d.level.length) out.push(`なつき Lv.${Math.max(...d.level)} に なった`);
  const wx = SEA && d.wx && SEA.weather.find(w => w.id === d.wx);
  return (wx ? wx.label + '。' : '') + (out.length ? `${nm()}は ` + out.join('、') + '。' : 'のんびり すごした。');
}
const WDAY = ['にち', 'げつ', 'か', 'すい', 'もく', 'きん', 'ど'];
function openDiary() {
  const ks = Object.keys(S.diary).sort((p, q) => dkDate(q) - dkDate(p)).slice(0, 7);
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px;max-height:100%;overflow:auto"><div class="row t16 nw">${ic('icon_diary', 's')}${esc(nm())}の にっき</div>
   ${ks.length ? ks.map(k => { const d = dkDate(k); return `<div style="border-top:2px dashed #C9A57A;padding-top:6px"><div class="t12 sub">${d.getMonth() + 1}/${d.getDate()}（${WDAY[d.getDay()]}）${k === dayKey() ? ' きょう' : ''}</div><div class="t12">${esc(diaryLine(k))}</div></div>`; }).join('') : '<div class="t12 sub">まだ なにも かいてないよ</div>'}
   <div class="row" style="gap:6px"><button class="win btn" data-act="status-back" style="flex:1"><span class="row t16">${ic('icon_back', 's')}もどる</span></button><button class="win btn" data-act="close-ov" style="flex:1"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div></div>`, 'modal');
}
// るすの あいだ：30分 いじょう あいて ひらいたら「おかえり！」
function openAway() {
  const a = awayInfo, h = Math.floor(a.min / 60), mi = Math.round(a.min % 60), lines = [];
  lines.push(h >= 24 ? `${Math.floor(h / 24)}にち ぶり だね` : h ? `${h}じかん${mi ? mi + 'ふん' : ''} ぶり だね` : `${mi}ふん ぶり だね`);
  if (a.slept >= 5) lines.push(`${nm()}は ${a.slept}ふん くらい ねていた`);
  if (a.pend > 0) lines.push(`${nm()}が コインを もっているよ（+${a.pend * CMD.coins.drop.amount}）`);
  if (R().needs.hunger < 35) lines.push(`${nm()}は おなかが すいている みたい`);
  const wx = weather(); if (wx) lines.push(`きょうの てんきは ${wx.label}`);
  const y = a.lastDay && a.lastDay !== dayKey() && S.diary[a.lastDay] ? diaryLine(a.lastDay) : '';
  ui.mode = 'away';
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px"><div class="t24 nw">おかえり！</div>
    <div class="t16">${lines.map(esc).join('<br>')}</div>
    ${y ? `<div class="win dark t12" style="padding:8px 12px">${ic('icon_diary', 'xs')} まえの ひの にっき：${esc(y)}</div>` : ''}
    <button class="win hot btn" data-act="away-ok"><span class="t16">▶ ただいま</span></button></div>`, 'light');
}
// 出迎え（「5-10」の 8）：ひらいた とき 住人が 手前まで 歩いてきて あいさつ。なつき Lv.4 から かけよって ハート
function greet() {
  ui.mode = 'view'; render();
  if (!here()) return;
  if (res.pose === 'sleep' || R().sleeping) return say(`${nm()}は ねている。そっと しておこう`);
  const lv4 = R().affection.level >= 4, g = CH.greet || {};
  res.path = []; res.job = null; res.on = null; res.z = 0; res.hop = null; res.greet = lv4 ? 'run' : 'walk';
  say(lv4 ? `${nm()}が かけよって きた！` : `${nm()}が こっちに くる。`);
  const done = () => { res.greet = null; res.pose = 'happy'; res.wait = 3; face(res.a + .5, res.b + .5);
    if (lv4) { bubble('bubble_heart', 3); sfx('mew'); say(`${nm()}が「おかえり」って よってきた！`); }
    else { bubble(g.bubble || CH.call_bubble || 'bubble_note', 3); say(word('greet', 'text')); } };
  if (!goTo((a, b) => b === 7 && a >= 3 && a <= 4 || a === 7 && b >= 3 && b <= 4, done)) res.greet = null;
}

// ---------- なつき（data/commands.json の affection） ----------
function levelUp(lv) {
  const L = ((CMD.affection && CMD.affection.levels) || []).find(x => x.lv === lv);
  const [x, y] = P(res.a, res.b, 30); [-10, 0, 10].forEach((d, i) => fx('fx_sparkle', x - 4 + d, y - 10 - i * 3, 1.2));
  bubble('bubble_heart', 3); sfx('level'); dlog('level', lv);
  say(`なつき Lv.${lv} に なった！${L && L.unlock ? ' ' + L.unlock : ''}`);
  if (lv >= unlockLv() && openRooms()) toast('となりの へやが つかえるように なった！');
  renderPanel();
}
function affBlock() {
  const a = R().affection, st = AFF_STEP(), max = AFF_MAX(), p = a.level >= max ? st : a.points - (a.level - 1) * st, L = (CMD.affection && CMD.affection.levels) || [];
  // ゲージと おなじ ならび：ハート・「なつき Lv.3」・プログレスバー（いまの Lv. の 中の 進捗）・％
  const pc = Math.round(p / st * 100);
  return `<div style="border-top:2px dashed #C9A57A;padding-top:6px"><div class="row t16" style="justify-content:space-between;gap:6px" id="affRow">${ic(AFF_ICON())}<span style="flex:1;min-width:0">${fitBox(`なつき Lv.${a.level}`, 16, 12)}</span>${pbar(pc, STW, '#E8726A', 'big')}<span class="t12" style="width:34px;text-align:right">${pc}%</span></div>
    <div class="t12 sub">${a.level < max ? `つぎの Lv.まで あと ${st - p}` : 'なつき さいこう！'}</div>
    ${L.filter(l => l.unlock).map(l => `<div class="t12 ${l.lv <= a.level ? '' : 'sub'}">${l.lv <= a.level ? '✓' : '・'} Lv.${l.lv} ${esc(l.unlock)}</div>`).join('')}</div>`;
}

// ---------- そと・へや・となりの へや（S.rooms は 左から ならぶ。0 は そと。S.here・住人の roomNo は ばんごう） ----------
const unlockLv = () => (CMD.rooms && CMD.rooms.unlock_level) || 2;
const YARD = () => START.yard || { name: 'そと', room: { base: 'yard_8x8', wallpaper: 'exterior_siding_8x8', flooring: 'flooring_grass_8x8' }, furniture: [] };
const isYard = (i = S.here) => !!(S.rooms && S.rooms[i] && S.rooms[i].kind === 'yard');
const here = () => (R().roomNo ?? S.here) === S.here;
const roomName = i => (S.rooms[i] && S.rooms[i].name) || (isYard(i) ? 'そと' : 'へや');
function syncRoom() { if (!S || !Array.isArray(S.rooms)) return; const r = S.rooms[S.here]; if (r) Object.assign(r, { room: S.room, furniture: S.furniture, drops: S.drops, treats: S.treats }); }
// かべがみ・床が リストに ない（そとでは where が out・both で ない）ときは いつもの もの（なまえは parked に とっておく）
function fixLook(rm, yard) {
  const def = yard ? YARD().room : START.room; if (yard) rm.base = def.base;
  for (const k of ['wallpaper', 'flooring']) { const pk = rm.parked || {}; if (pk[k] && placeOk(pk[k], yard)) { rm[k] = pk[k]; delete pk[k]; } if (!placeOk(rm[k], yard)) { if (M[rm[k]]) { if (!yard) pk[k] = rm[k]; } else pk[k] = rm[k]; rm[k] = def[k]; } if (Object.keys(pk).length) rm.parked = pk; else delete rm.parked; }
}
// 床・かべの where：なし＝へやだけ、out＝そとだけ、both＝どちらも
const placeOk = (n, yard) => { const m = M[n]; if (!m) return false; const w = m.where || 'in'; return w === 'both' || (yard ? w === 'out' : w === 'in'); };
function yardRoom() {
  const Y = YARD();
  return { kind: 'yard', name: Y.name || 'そと', room: { ...Y.room, palette: S.room.palette ?? null, tint: false }, furniture: (Y.furniture || []).filter(f => M[f.name]).map((f, i) => ({ id: 'y' + i, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' })), drops: [], treats: [] };
}
// 保存データを そと・へや（・となり）の ならびに する。そとが ない ころの データは 左に そとを たす（ばんごうが 1つ ずれる）
function ensureRooms() {
  if (!Array.isArray(S.rooms)) { S.rooms = [yardRoom(), { name: 'へや', room: S.room, furniture: S.furniture, drops: S.drops, treats: S.treats }]; S.here = 1; if (S.resident.roomNo === undefined || S.resident.roomNo === 0) S.resident.roomNo = 1; return; }
  if (!S.rooms.some(r => r.kind === 'yard')) { S.rooms.unshift(yardRoom()); S.here = (S.here || 0) + 1; S.resident.roomNo = (S.resident.roomNo ?? S.here - 1) + 1; S.parked.forEach(f => { if (f.room !== undefined) f.room++; }); }
  S.here = clamp(S.here ?? 1, 0, S.rooms.length - 1);
}
function loadRooms() { // 見ていない へやも、ない 家具は parked に よける（room に へやの ばんごう）。もどったら その へやに もどす
  S.rooms.forEach((r, i) => {
    if (i === S.here) return;
    if (!Array.isArray(r.furniture)) r.furniture = [];
    S.parked.push(...r.furniture.filter(f => !M[f.name]).map(f => ({ ...f, room: i }))); r.furniture = r.furniture.filter(f => M[f.name]);
    S.parked = S.parked.filter(f => { if (f.room !== i || !M[f.name] || !(isWall(f) ? gridWall(f, r.furniture, isYard(i)) : fits(f, null, r.furniture, isYard(i)))) return true; const g = { ...f }; delete g.room; r.furniture.push(g); return false; });
    r.room = r.room || { ...START.room }; fixLook(r.room, isYard(i));
  });
}
// へやの ならび：S.roomOrder は へやの ばんごう（S.rooms の 何ばんめ）を 左から ならべた もの。バーと スライドの 向きは この ならび
function ensureOrder() { const n = S.rooms.length, o = Array.isArray(S.roomOrder) ? S.roomOrder.filter((v, k, a) => Number.isInteger(v) && v >= 0 && v < n && a.indexOf(v) === k) : []; for (let i = 0; i < n; i++) if (!o.includes(i)) o.push(i); S.roomOrder = o; }
const posOf = i => S.roomOrder.indexOf(i);
function moveRoom(i, d) { const o = S.roomOrder, k = o.indexOf(i), j = k + d; if (k < 0 || j < 0 || j >= o.length) return false; [o[k], o[j]] = [o[j], o[k]]; save(); roomBtn(); return true; }
const indoor = () => (S.rooms || []).filter(r => r.kind !== 'yard').length;
function openRooms() { // なつき Lv.2 で となりの へやを 右に たす（あれば なにも しない）
  if (!Array.isArray(S.rooms) || indoor() >= ((CMD.rooms && CMD.rooms.max) || 2)) return false;
  const doors = START.furniture.filter(f => M[f.name] && (M[f.name].window || M[f.name].door)).map((f, i) => ({ id: 'r2_' + i, name: f.name, a: f.a, b: f.b, z: f.z || 0, dir: f.dir || 'right' }));
  S.rooms.push({ name: 'となりの へや', room: { ...START.room, palette: S.room.palette ?? null, tint: false }, furniture: doors, drops: [], treats: [] });
  if (Array.isArray(R().seen)) R().seen.push(...doors.map(f => f.id));
  ensureOrder(); save(); return true;
}
function frontTile(f) { const w = M[f.name].foot[0], L = f.dir === 'left', c = clamp(Math.floor((L ? f.b : f.a) + w / 2), 0, 7); return L ? [0, c] : [c, 0]; }
function entryTile() { const door = S.furniture.find(f => M[f.name].door), bl = blockedSet(); let t = door ? frontTile(door) : [4, 7]; if (bl.has(t[0] + ',' + t[1])) { const p = bfs(t, (a, b) => !bl.has(a + ',' + b), true); if (p) t = p[p.length - 1]; } return t; }
function enterAt() { const t = entryTile(); Object.assign(res, { a: t[0] + .5, b: t[1] + .5, pose: 'idle', wait: 1.5, path: [], on: null, z: 0, hop: null, job: null }); }
// へやを かえる：となりの ばんごうへ。右へ いくと 画面が 左へ スライドする
let sliding = false;
function goRoom(i, quick) {
  if (!S.rooms[i] || i === S.here || sliding || ui.mode !== 'view') return false;
  if (gst) endVisit();
  bird = null;
  const from = S.here, plan = here() ? followPlan(i) : null, dir = Math.sign(posOf(i) - posOf(S.here));
  const old = quick ? null : stage.cloneNode(true);
  syncRoom(); S.here = i; const r = S.rooms[i]; S.room = r.room; S.furniture = r.furniture; S.drops = r.drops || (r.drops = []); S.treats = r.treats || (r.treats = []);
  ui.mode = 'view'; tintMemo.k = null;
  const nm_ = roomName(i), to = isYard(i) ? 'そとに でた。' : `${nm_}に きた。`, fr = roomName(from), sl = () => R().sleeping || res.pose === 'sleep';
  res.late = null;
  if (plan && plan.go) { R().roomNo = i; enterAt(); say(to + (plan.why === 'food' ? `${nm()}も ごはんの においに つられて ついてきた。` : `${nm()}も ついてきた。`)); }
  else if (plan) { // ついてこない：もとの へやに のこる（あとから くる ことも ある）
    R().roomNo = from;
    if (plan.late) res.late = { to: i, at: now() + rnd(...MOVE().late.sec) * 1000 };
    say(to + ({ sleep: `${nm()}は ${fr}で ねている。`, busy: `${nm()}は ${fr}で ごはんに むちゅう。`, food_here: `${nm()}は ごはんの そばから はなれない。`, sleepy: `${nm()}は ねむそうに ${fr}に のこった。` }[plan.why] || `${nm()}は ${fr}に のこった。`));
  }
  else if (here()) say(to + (sl() ? `${nm()}は ここで ねている。` : `${nm()}が いた。`));
  else say(to + `${nm()}は ${roomName(R().roomNo)}${sl() ? 'で ねている' : 'に いる'}。`);
  save(); render(); paint();
  if (old) slide(old, dir);
  return true;
}
function slide(old, dir) { // MUSE.md「5-7」の スライドの つくりかた と おなじ
  const W_ = box.clientWidth, opt = { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' };
  old.removeAttribute('id'); old.classList.add('oldstage'); old.style.pointerEvents = 'none'; box.insertBefore(old, stage);
  sliding = true;
  if (!old.animate) { old.remove(); sliding = false; return; }
  // stage の 拡大は transform なので、スライドは translate で うごかす
  const a = old.animate([{ translate: '0 0' }, { translate: `${-dir * W_}px 0` }], opt);
  const b = stage.animate([{ translate: `${dir * W_}px 0` }, { translate: '0 0' }], opt);
  Promise.all([a.finished, b.finished]).finally(() => { old.remove(); b.cancel(); sliding = false; });
}
// ---------- 住人が じぶんで へやを うごく（data/commands.json の rooms.move） ----------
const MOVE = () => Object.assign({ follow: { base: .5, min: .05, max: .95, mods: [] }, late: { chance: .5, sec: [6, 20] }, wander: { chance: .04, stay_sec: [40, 120] }, visit_you: { base: .03, per_level: .02, pet: .08 } }, (CMD.rooms && CMD.rooms.move) || {});
// たしかめ用：URL に ?test=1 か ui.force で きめうち に できる（1＝かならず、0＝しない）
const TEST_FORCE = /[?&]test=1\b/.test(location.search) ? { follow: 1, late: 0, wander: 0, visit: 1, bird: 0, routine: 0, likes: 0, dream: 0, talk: 0, sniff: 0, gait: 0, look: 0, season: 0, greet: 0, night: 0 } : null;
// ui.force の キーが TEST_FORCE（?test=1）より さき。どちらにも ない キーは ふつうに ランダム
const forceOf = () => (ui.force || TEST_FORCE) && Object.assign({}, TEST_FORCE, ui.force);
const forced = k => { const f = forceOf(); return f && k in f ? !!f[k] : null; };
const roll = (k, p) => { const f = forceOf(); return f && k in f ? !!f[k] : Math.random() < p; };
const usesFor = (f, kind) => { const u = ((M[f.name] && M[f.name].use) || {})[kind]; return u && (u === 'any' || u === CH.build); };
const roomOf = i => i === S.here ? { furniture: S.furniture, treats: S.treats } : S.rooms[i] || { furniture: [], treats: [] };
const hasFood = i => { const r = roomOf(i); return (S.bowl === 'full' && r.furniture.some(f => usesFor(f, 'eat'))) || (r.treats || []).some(t => !t.z); };
// へやを かえた とき ついてくるか：ねている・たべている・ねむい・おなかが すいて ここに ごはんが ある なら のこる。ごはんが むこうに あれば ついてくる。ほかは なつきと きぶんで きまる
// 画面に 出す ゲージの 値（invert の ものは 100−値）
const gShowOf = need => { const g = CMD.gauges.items.find(x => x.need === need), v = R().needs[need]; return v === undefined ? undefined : g && g.invert ? 100 - v : v; };
const followChance = () => { const f = MOVE().follow; let p = f.base ?? .5; for (const m of f.mods || []) { const v = gShowOf(m.gauge); if (v !== undefined && (m.lte === undefined || v <= m.lte) && (m.gte === undefined || v >= m.gte)) p += m.add; } return clamp(p, f.min ?? .05, f.max ?? .95); };
function followPlan(i) {
  const n = R().needs;
  if (R().sleeping || res.pose === 'sleep') return { go: false, why: 'sleep' };
  if (res.job || res.pose === 'eat') return { go: false, why: 'busy' };
  if (n.hunger < 30) { if (hasFood(i)) return { go: true, why: 'food' }; if (hasFood(S.here)) return { go: false, why: 'food_here' }; }
  if (n.sleepy >= 70) return { go: false, why: 'sleepy' };
  if (roll('follow', followChance())) return { go: true, why: 'follow' };
  return { go: false, why: 'stay', late: roll('late', MOVE().late.chance) };
}
function comeHere(text) { res.awayUntil = 0; res.late = null; R().roomNo = S.here; R().sleeping = false; enterAt(); bubble('bubble_note', 2); say(text); save(); }
// 住人が いない へや を 見ている あいだ（3びょう ごと）：ねていれば ねつづける。あとから ついてくる・おなかが すいて こっちに ごはんが あれば くる・なつきと きぶんで ときどき くる
function absentThink() {
  res.wait = 3;
  const n = R().needs, lv = R().affection.level, mv = MOVE();
  if (R().sleeping || res.pose === 'sleep') { if (n.sleepy > 20) { res.pose = 'sleep'; return; } R().sleeping = false; res.pose = 'idle'; }
  if (res.late) { if (res.late.to !== S.here) res.late = null; else if (now() >= res.late.at) return comeHere(`${nm()}が あとから ついてきた。`); else return; }
  // むこうの へやで おなかが すいて、そこに ごはんが あれば みえない ところで たべる
  if (n.hunger < 30 && S.bowl === 'full' && roomOf(R().roomNo).furniture.some(f => usesFor(f, 'eat'))) { applyEffect(cmd('feed').items.find(x => x.action === 'fill_bowl').effect); S.bowl = 'empty'; dlog('eat'); save(); return; }
  if (n.hunger < 30 && hasFood(S.here)) return comeHere(`${nm()}が ごはんの においに つられて きた。`);
  if (res.awayUntil && now() < res.awayUntil) return;
  res.awayUntil = 0;
  const v = mv.visit_you;
  if (roll('visit', v.base + v.per_level * lv + (n.pet >= 70 ? v.pet : 0))) comeHere(isYard() ? `${nm()}も そとに でてきた。` : `${nm()}が こっちの へやに きた。`);
}
// ---------- くらしの 動き（data/commands.json の life。MUSE.md「5-10」） ----------
const LIFE = () => Object.assign({ routine: { chance: .25, spot: { あさ: 'window', ひる: 'sun', ゆうがた: 'sun', よる: 'bed' }, sec: [6, 12] }, gait: { fast_gauge: 'play', fast_gte: 70, fast: 1.6, slow_gauge: 'sleepy', slow_lte: 30, slow: .6 }, sniff: { sec: 3 }, likes: { chance: .2, show_min: 3, use: 1, pet: 2 }, look: { sec: 1.2 }, dream: { chance: .25, talk: .35 }, bird: { chance: .03, sec: 8, bands: ['あさ', 'ひる', 'ゆうがた'] } }, CMD.life || {});
const shortName = n => (M[n] ? M[n].label : n).replace(/（.*$/, '');
// 1. 気分で 歩きかた：たのしい が たかいと 小走り、げんき が ひくいと ゆっくり
const gait = () => { if (forced('gait') === false) return 1; const g = LIFE().gait; if (res.greet === 'run') return g.fast; const f = gShowOf(g.fast_gauge), sl = gShowOf(g.slow_gauge); return sl !== undefined && sl <= g.slow_lte ? g.slow : f !== undefined && f >= g.fast_gte ? g.fast : 1; };
// 2. 時間帯の おきにいりの ばしょ：あさは 窓の まえ、ひる・ゆうがたは 日なた（時間で うごく）、よるは ねどこの そば
function routine() {
  const L = LIFE().routine, kind = L.spot[band()], sec = rnd(...L.sec);
  if (kind === 'window') { const w = S.furniture.find(f => M[f.name].window); if (w && !isYard() && goTo(frontOf(w), () => { face(...frontTile(w).map(v => v + .5)); res.pose = 'sit'; res.wait = sec; say(`${nm()}は まどの そとを ながめている。`); })) return true; }
  if (kind === 'sun' && LIFE().season.hot.includes(monthNow())) return goShade(sec);
  if (kind === 'sun') { const sn = sunlight(); if (sn) { const [fa, fb] = footOf(sn), bl = blockedSet(); if (goTo((a, b) => a >= sn.a && a < sn.a + fa && b >= sn.b && b < sn.b + fb && !bl.has(a + ',' + b), () => { res.pose = 'sit'; res.wait = sec; bubble('bubble_zzz', 2); say(`${nm()}は ひなたで うとうと している。`); })) return true; } }
  if (kind === 'bed') { const bed = useList('sleep')[0]; if (bed && goTo(adjacentTo(bed), () => { face(bed.a + .5, bed.b + .5); res.pose = 'sit'; res.wait = sec; say(`${nm()}は ねどこの そばで くつろいでいる。`); })) return true; }
  return false;
}
// 3. あたらしい 家具に きづいて しらべる（R().seen に 見た 家具の id）
const allFurnIds = () => [...new Set([...(S.rooms || []).flatMap(r => (r.furniture || []).map(f => f.id)), ...S.furniture.map(f => f.id)])];
function seedSeen() { R().seen = allFurnIds(); }
function sniffNew() {
  if (!Array.isArray(R().seen)) seedSeen();
  const seen = new Set(R().seen), f = S.furniture.find(x => !seen.has(x.id) && M[x.name]); if (!f) return false;
  R().seen = [...R().seen.filter(id => allFurnIds().includes(id)), f.id];
  const sec = LIFE().sniff.sec, item = shortName(f.name), m = M[f.name], u = m.use || {};
  const kind = isWall(f) ? null : ['relax', 'sleep', 'play'].find(k => u[k] && (u[k] === 'any' || u[k] === CH.build) && (k === 'play' || m.spot === 'on' || m.spot === 'in'));
  const fin = (pose, b) => { res.pose = pose; res.wait = sec; bubble(b, 2); dlog('newf', item); save(); };
  // 「5-10」の 3：使いみちが あれば その とおりに 1かい つかって みる。なければ そばで しらべる
  if (kind) return useFurniture(f, () => { fin(kind === 'play' ? 'happy' : 'sit', 'bubble_heart'); res.wait = sec + 2; say(word('try', 'use', item)); }) || (save(), false);
  return goTo(isWall(f) ? frontOf(f) : adjacentTo(f), () => { if (isWall(f)) face(...frontTile(f).map(v => v + .5)); else face(f.a + .5, f.b + .5); fin('idle', 'bubble_surprise'); say(word('try', 'look', item)); }) || (save(), false);
}
// 「5-10」の 9. きせつと 天気で すごす ばしょ（life.season）：さむい 月は warm の 家具の そば。あつい 月は 日なたの かわりに ひかげ（routine の sun）
function seasonSpot() {
  const se = LIFE().season; if (!se.warm.includes(monthNow()) || !roll('season', se.chance)) return false;
  const f = pick(S.furniture.filter(x => M[x.name].fun === 'warm')); if (!f) return false;
  if (funOf(f)) return doFun(f);
  return goTo(frontOf(f), () => { face(f.a + .5, f.b + .5); res.pose = 'sit'; res.wait = rnd(20, 40); bubble('bubble_heart', 2); say(word('season', 'warm', shortName(f.name))); });
}
function goShade(sec) {
  const sn = sunlight(), bl = blockedSet(), c = sn ? [sn.a + 1, sn.b + .5] : [0, 0]; let best = null, bd = -1;
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { if (bl.has(a + ',' + b)) continue; const d = Math.hypot(a + .5 - c[0], b + .5 - c[1]) + Math.random() * .5; if (d > bd) { bd = d; best = [a, b]; } }
  return !!best && goTo((a, b) => a === best[0] && b === best[1], () => { res.pose = 'sit'; res.wait = sec; say(word('season', 'shade')); });
}
// 「5-10」の 10. よるの したく（life.night）：よる ねる まえに へやの あかりを けしに いく。おきたら つけに いく
function switchLight(on) { // ちかい 明かりから じゅんに、いける ものへ
  return S.furniture.filter(f => M[f.name].light).sort((p, q) => Math.hypot(p.a - res.a, p.b - res.b) - Math.hypot(q.a - res.a, q.b - res.b)).some(f => goTo(frontOf(f), () => { if (isWall(f)) face(...frontTile(f).map(v => v + .5)); else face(f.a + .5, f.b + .5); if (curRoom()) curRoom().lightsOff = !on; sfx('tick'); res.pose = 'idle'; res.wait = LIFE().night.sec; say(word('night', on ? 'on' : 'off')); save(); }));
}
function lightsOut() { return forced('night') !== false && !isYard() && LIFE().night.bands.includes(band()) && lampsOn() && S.furniture.some(f => M[f.name].light) && switchLight(false); }
function lightsBack() { const r = curRoom(); if (!r || !r.lightsOff || forced('night') === false) return false; if (band() === 'ひる' || !S.furniture.some(f => M[f.name].light)) { r.lightsOff = false; return false; } return switchLight(true); }
// 4. おきにいりを おぼえる（R().likes に 家具の 名前ごとの 回数。つかった・なでられた ところ）
function likeAdd(name, k) { if (!name || name === 'sunlight_2x1') return; const L = R().likes || (R().likes = {}); L[name] = (L[name] || 0) + (LIFE().likes[k] || 1); }
const favName = () => { const L = R().likes || {}, top = Object.entries(L).sort((p, q) => q[1] - p[1])[0]; return top && top[1] >= LIFE().likes.show_min ? top[0] : null; };
function goFav() {
  const fn = favName(), f = fn && S.furniture.find(x => x.name === fn); if (!f) return false;
  return (isWall(f) ? goTo(frontOf(f), () => { face(...frontTile(f).map(v => v + .5)); res.pose = 'sit'; res.wait = rnd(15, 30); say(`${nm()}は おきにいりの ${shortName(fn)}の そばに いる。`); }) : useFurniture(f, () => { res.pose = 'sit'; res.wait = rnd(5, 9); bubble('bubble_heart', 2); say(`${nm()}は おきにいりの ${shortName(fn)}で くつろいでいる。`); }));
}
// 5. タップした ところを ふりむいて 見る
function lookAt(X) {
  if (forced('look') === false || !here() || R().sleeping || res.pose === 'sleep' || res.path.length || res.hop || res.job || res.pose === 'eat') return;
  const [rx] = P(res.a, res.b, res.z); res.flip = X < rx; res.wait = Math.max(res.wait, LIFE().look.sec); if (Math.random() < .3) bubble('bubble_dots', .8);
}
// 6. ねごと・ゆめ：きょう した ことが ゆめに 出る
function dream() {
  const D = LIFE().dream; if (!roll('dream', D.chance)) return;
  const d = (S.diary || {})[dayKey()] || {}, opts = [['treat', CH.call_bubble || 'bubble_fish', 'おやつ'], ['eat', CH.call_bubble || 'bubble_fish', 'ごはん'], ['pet', 'bubble_heart', 'なでなで'], ['wand', 'bubble_note', 'ねこじゃらし'], ['yarn', 'bubble_note', 'けいとだま']].filter(o => d[o[0]]);
  const o = opts.length ? pick(opts) : [null, 'bubble_zzz', ''];
  bubble(o[1], 2.5); if (o[2] && roll('talk', D.talk)) say(`${nm()}は ねごとを いった。「むにゃ… ${o[2]}…」`);
}
// 7. まどの そとに ことりが くる
let bird = null;
function birdCome() {
  const B = LIFE().bird, w = S.furniture.find(f => M[f.name].window), wx = weather();
  if (isYard() || !w || !B.bands.includes(band()) || (wx && wx.fall)) return false;
  bird = { w, until: now() + B.sec * 1000, fly: 0 };
  say(`まどの そとに ことりが きた！`);
  goTo(frontOf(w), () => { face(...frontTile(w).map(v => v + .5)); res.pose = 'ready_1'; res.wait = B.sec; bubble('bubble_surprise', 2); say(`まどの そとに ことりが きた！${nm()}は じっと みている。`); });
  return true;
}
function birdTick() { if (!bird) return; if (!bird.fly && now() >= bird.until) { bird.fly = now(); if (here() && res.pose === 'ready_1') { res.pose = 'idle'; bubble('bubble_dots', 2); say(`ことりは とんでいった。${nm()}は ざんねんそう。`); } } if (bird.fly && now() - bird.fly > 900) bird = null; }

// ドアまで 歩いて べつの へやへ いく
function leaveTo(i, onLeave) {
  const door = S.furniture.find(f => M[f.name].door), go = () => { R().roomNo = i; res.path = []; res.on = null; res.z = 0; res.wait = 3; onLeave(); save(); };
  if (door && goTo(frontOf(door), go)) return true;
  go(); return true;
}
// きまぐれに ほかの へやへ あそびに いく（あめ・ゆきの 日は そとへ いかない。あそびたい ときは おもちゃの ある へやを えらぶ）
function wanderOff() {
  const wx = weather(), ok = S.rooms.map((r, j) => j).filter(j => j !== S.here && !(isYard(j) && wx && wx.fall));
  if (!ok.length) return false;
  const toy = ok.filter(j => roomOf(j).furniture.some(f => usesFor(f, 'play'))), j = R().needs.play >= 50 && toy.length ? pick(toy) : pick(ok);
  return leaveTo(j, () => { res.awayUntil = now() + rnd(...MOVE().wander.stay_sec) * 1000; say(`${nm()}は ${roomName(j)}へ ${isYard(j) ? 'さんぽに' : 'あそびに'} いった。`); });
}
// この へやに ない もの（ねる・たべる）が ほかの へやに あれば、ドアから そっちへ いく（そとからは へやへ）
function goOtherRoom(kind) {
  const near = S.rooms.map((r, j) => j).filter(j => j !== S.here && roomOf(j).furniture.some(f => usesFor(f, kind))).sort((p, q) => Math.abs(posOf(p) - posOf(S.here)) - Math.abs(posOf(q) - posOf(S.here)));
  const i = near.length ? near[0] : -1; if (i < 0) return false;
  const where = roomName(i);
  return leaveTo(i, () => {
    if (kind === 'sleep') { res.pose = 'sleep'; R().sleeping = true; dlog('sleep'); say(`${nm()}は ${where}へ ねに いった。`); }
    else { res.askedAt = now(); if (S.bowl === 'full') { applyEffect(cmd('feed').items.find(x => x.action === 'fill_bowl').effect); S.bowl = 'empty'; dlog('eat'); say(`${nm()}は ${where}へ ごはんを たべに いった。`); } else say(`${nm()}は ${where}へ いった。`); res.awayUntil = now() + 15000; }
  });
}
// 01 の 部屋の した：ぜんぶの へやの ボタンを 左から ならべる（そと・へや・となりの へや）。いまの へやは こい いろ＋えんぴつ、住人の いる へやに 足あと
// いまの へやの ボタンを おすと なまえを かえる。ほかの へやの ボタンで その へやへ いく
const ROOM_NAME_MAX = 8;
let rbar = null;
function roomBtn() {
  if (!rbar) { rbar = document.createElement('div'); rbar.className = 'roombar'; rbar.setAttribute('role', 'tablist'); box.appendChild(rbar); }
  const can = ui.mode === 'view'; rbar.style.display = can ? '' : 'none'; if (!can) return; // コマンドを えらんで いる あいだ（メニュー）は 出さない
  const at_ = R().roomNo ?? S.here, key = JSON.stringify([S.here, at_, nm(), S.roomOrder, S.rooms.map((r, i) => roomName(i))]);
  if (rbar.dataset.k === key) return; rbar.dataset.k = key;
  box.setAttribute('aria-label', `${roomName(S.here)}${here() ? `。${nm()}が いる` : ''}`); // 部屋の 絵の 代わりの 文（「0-4」の 7）
  rbar.innerHTML = S.roomOrder.map(i => { const cur = i === S.here, res_ = at_ === i;
    return `<button class="win roomsw t12 nw${cur ? ' cur' : ''}" role="tab" data-act="room-go" data-i="${i}" aria-selected="${cur}" aria-label="${esc(roomName(i))}${res_ ? `（${esc(nm())}が いる）` : ''}">${res_ ? ic(cur ? 'icon_paw_light' : 'icon_paw', 'xs paw') : ''}<span class="rn">${esc(roomName(i))}</span></button>`; }).join('');
}
function openRename(i = S.here) {
  renameIdx = i;
  openOv(`<div class="win" id="renameWin" style="display:flex;flex-direction:column;gap:6px">
    <div class="row t16 nw" style="gap:6px">${ic('icon_pen', 's')}へやの なまえ<span class="t12 sub">（${ROOM_NAME_MAX}もじ まで）</span></div>
    <div class="row" style="gap:6px"><input id="roomIn" class="input" maxlength="${ROOM_NAME_MAX}" value="${esc(roomName(i))}" enterkeyhint="done" style="flex:1;min-width:0">
      <button class="win hot btn" data-act="room-name" style="width:auto;flex:none;padding:0 12px"><span class="row t16 nw">${ic('icon_check', 's')}かんりょう</span></button></div></div>`, 'kb');
  const inp = $('#roomIn'); inp.focus(); inp.select(); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); renameRoom(); } });
  kbFit();
}
// キーボードが 出ても かくれない：入力の ウィンドウは 画面の 上に おき、見えている はんい（visualViewport）の 上に あわせる
function kbFit() {
  if (!ov.classList.contains('kb')) return; const vv = window.visualViewport;
  ov.style.paddingTop = vv ? `${Math.max(8, vv.offsetTop + 8)}px` : '';
}
if (window.visualViewport) { visualViewport.addEventListener('resize', kbFit); visualViewport.addEventListener('scroll', kbFit); }
let renameIdx = 0;
function renameRoom() {
  const inp = $('#roomIn'), i = renameIdx; if (!inp || !S.rooms[i]) return;
  const v = inp.value.replace(/\s+/g, ' ').trim().slice(0, ROOM_NAME_MAX), old = roomName(i);
  if (v && v !== old) { S.rooms[i].name = v; save(); roomBtn(); }
  openSettings(); // なまえは「せってい」から かえる ので、おわったら「せってい」に もどる
  if (v && v !== old) { const m = document.getElementById('roomMsg'); if (m) m.textContent = `「${old}」を「${v}」に した`; }
}

// ---------- 家具で あそぶ（manifest の fun → character.json の fun）・はちうえ ----------
function funOf(f) { const k = M[f.name] && M[f.name].fun, c = k && CH.fun && CH.fun[k]; return c ? { k, ...c } : null; }
function frontOf(f) {
  if (!isWall(f)) return adjacentTo(f);
  const t = frontTile(f), bl = blockedSet(); return (a, b) => !bl.has(a + ',' + b) && Math.abs(a - t[0]) + Math.abs(b - t[1]) <= 1;
}
function doFun(f, asked) {
  const fu = funOf(f); if (!fu || !here()) return false;
  const wx = weather(), txt = (wx && wx.fall && fu['text_' + wx.fall]) || fu.text;
  const done = () => {
    if (isWall(f)) { const t = frontTile(f); face(f.dir === 'left' ? -1 : t[0] + .5, f.dir === 'left' ? t[1] + .5 : -1); } else { const [fa, fb] = footOf(f); face(f.a + fa / 2, f.b + fb / 2); }
    res.pose = fu.pose || 'idle'; res.wait = Math.max(CMD.fun.min_sec || 12, fu.sec || 15); if (fu.bubble) bubble(fu.bubble, 3);
    say(`${nm()}は ${txt}。`); dlog('fun', fu.k); if (fu.sound) sfx(fu.sound);
    const day = S.diary[dayKey()] || {}; day.funN = (day.funN || 0) + 1;
    applyEffect((CMD.fun && CMD.fun.effect) || { play: -10, affection: 1 }, day.funN > ((CMD.fun && CMD.fun.affection_per_day) || 10) ? 0 : 1);
  };
  res.path = []; res.job = null; res.on = null; res.z = 0;
  if (asked) say(`${nm()}を ${shortLabel(f.name)}に さそった。`);
  return goTo(frontOf(f), done);
}
let pickAsk = null, pickT = 0;
function furnTap(f) {
  if (M[f.name].grow) return waterPlant(f);
  if (M[f.name].light && curRoom() && curRoom().lightsOff) { curRoom().lightsOff = false; sfx('tick'); save(); return say(`あかりを つけた。`); }
  if (!funOf(f)) return;
  if (!here()) return say(`${nm()}は ${roomName(R().roomNo)}で ねている。`);
  if (res.pose === 'sleep') return say(`${nm()}は ねている。そっと しておこう`);
  if (!doFun(f, true)) say(`${nm()}は そこまで いけない みたい。`);
}
function nearSun(f) { if (isYard()) return true; const s = sunlight('ひる', true); if (!s) return false; const [sa, sb] = footOf(s), r = (CMD.plant && CMD.plant.near) || 2; for (let i = 0; i < sa; i++) for (let j = 0; j < sb; j++) if (Math.max(Math.abs(f.a - (s.a + i)), Math.abs(f.b - (s.b + j))) <= r) return true; return false; }
function waterPlant(f) {
  const g = f.grow || (f.grow = { stage: 0, prog: 0, last: '' }), max = M[f.name].grow.length - 1, PL = CMD.plant || {}, coins = PL.pick_coins || 15;
  const [x, y] = P(f.a + .5, f.b + .5, 24);
  if (g.stage >= max) {
    if (pickAsk === f && now() - pickT < 5000) { pickAsk = null; g.stage = 1; g.prog = 0; dlog('pick'); fx('fx_sparkle', x - 4, y - 8, 1); earn(coins, 'はなを つんだ！'); save(); return; }
    pickAsk = f; pickT = now(); return say(`はなが さいている。もう いちど タップで つむ（コイン +${coins}）`);
  }
  if (g.last === dayKey()) return say('きょうは もう みずを あげたよ。また あしたね');
  const sun = nearSun(f); g.last = dayKey(); g.prog += sun ? 1 : .5; dlog('water'); sfx('water'); fx('fx_sparkle', x - 4, y - 8, 1);
  if (g.prog >= 1) { g.stage++; g.prog = 0; if (g.stage >= max) dlog('bloom'); say(`みずを あげた。${['', 'めが でた！', 'つぼみが ついた！', 'はなが さいた！'][g.stage] || 'おおきく なった！'}`); }
  else say(`みずを あげた。${sun ? '' : 'ひなたの ちかくだと はやく そだつよ'}`);
  save();
}

// ---------- きせかえ（data/commands.json の wear。かうと ずっと つかえる。つける・はずすは ただ） ----------
const dr = { pend: null, t: 0, tab: null, page: 0 };
const wearTabs = () => (CMD.wear && CMD.wear.tabs) || [{ id: 'all', label: 'すべて', slots: null }];
const wearList = () => [...((CMD.wear && CMD.wear.items) || []), ...((S.wear && Array.isArray(S.wear.extra) && S.wear.extra) || [])].filter(w => w && M[w.image] && M[w.image].kind === 'wear' && Number.isFinite(w.price)); // extra：Muse が アバターに あわせて ふやした 小物
function enterDress() {
  if (outNow()) return say(`${nm()}は おつかいに いっているよ。あと ${errandLeft()}ぷん`);
  if (!here()) return say(`${nm()}は ${roomName(R().roomNo)}で ねている。`);
  if (res.pose === 'sleep') return say(`${nm()}は ねている。おきてからに しよう`);
  ui.mode = 'dress'; ui.hold = true; Object.assign(res, { path: [], job: null, wait: 1, pose: 'idle', on: null, z: 0, hop: null });
  say('どれを つける？ タップで つける・はずす'); render();
}
function exitDress() { ui.mode = 'view'; ui.hold = false; res.wait = 1; save(); say(idleMsg()); render(); }
function renderDress() {
  const on = Object.values(S.wear.on || {}), tabs = wearTabs(), tab = tabs.find(t => t.id === dr.tab) || tabs[0]; dr.tab = tab.id;
  const list = wearList().filter(w => !tab.slots || tab.slots.includes(M[w.image].slot)), pages = Math.max(1, Math.ceil(list.length / 10)); dr.page = clamp(dr.page, 0, pages - 1);
  const worn = tab.slots ? tab.slots.map(sl => S.wear.on[sl]).filter(Boolean) : [];
  panel.innerHTML = `<div class="win edp" style="padding:8px 10px"><div class="row" style="justify-content:space-between;gap:6px;flex:none"><div class="tabs" style="margin:0">${tabs.map(t => `<button data-act="wear-tab" data-tab="${t.id}" class="${t.id === tab.id ? 'on' : ''}">${esc(t.label)}</button>`).join('')}</div>
   <span class="row t12 sub nw" id="menuCoins" style="gap:2px">${ic(CMD.coins.icon, 'xs')}${W().coins}</span>${pages > 1 ? `<div class="pager" style="margin:0;gap:4px"><button data-act="wear-pg" data-d="-1" aria-label="まえ" ${dr.page ? '' : 'disabled'}>◀</button><button data-act="wear-pg" data-d="1" aria-label="つぎ" ${dr.page < pages - 1 ? '' : 'disabled'}>▶</button></div>` : ''}</div>
   <div class="cat" style="margin:6px 0;grid-template-columns:repeat(5,minmax(0,1fr))">${list.slice(dr.page * 10, dr.page * 10 + 10).map(w => { const n = w.image, own = S.wear.owned.includes(n), u = on.includes(n), m = M[n]; return `<button class="slot${u ? ' used' : ''}" data-act="wear" data-n="${n}">${u ? '<span class="price row nw">つけてる</span>' : own ? '' : `<span class="price row nw">${ic(CMD.coins.icon, 'xs')}${w.price}</span>`}<img src="${srcOf(n)}" style="height:${Math.min(24, m.h * 2)}px;top:${u || !own ? 14 : 8}px" alt=""><div class="nm">${fitBox(esc(m.label), 10, 9)}</div></button>`; }).join('')}</div>
   <div class="row" style="gap:6px;flex:none">${worn.length ? `<button class="win btn" data-act="wear-off" style="flex:1"><span class="row t16 nw">${ic('icon_close', 's')}はずす</span></button>` : ''}<button class="win btn" data-act="dress-end" style="flex:1"><span class="row t16 nw">${ic('icon_check', 's')}かんりょう</span></button></div></div>`;
}
function wearTap(n) {
  const w = wearList().find(x => x.image === n); if (!w) return; const slot = M[n].slot;
  if (S.wear.on[slot] === n) { delete S.wear.on[slot]; say(`${M[n].label}を はずした。`); save(); return renderDress(); }
  if (!S.wear.owned.includes(n)) {
    if (dr.pend !== n || now() - dr.t > 5000) { dr.pend = n; dr.t = now(); return say(W().coins < w.price ? short(w.price) : `${M[n].label}は ${w.price}コイン。もう いちど タップで かう`); }
    dr.pend = null; if (!buyWear(n)) return say(short(w.price));
  }
  putWear(n);
}
function buyWear(n) { const w = wearList().find(x => x.image === n); if (!w) return false; if (S.wear.owned.includes(n)) return true; if (!pay(w.price)) return false; S.wear.owned.push(n); sfx('coin'); save(); return true; }
function putWear(n) {
  if (!S.wear.owned.includes(n) || !M[n]) return false;
  S.wear.on[M[n].slot] = n; res.pose = 'happy'; res.wait = 1.5; bubble('bubble_heart', 1.5); sfx('pop'); dlog('wear', n);
  say(`${M[n].label}を つけた！ にあってる`); if (ui.mode === 'dress') renderDress(); save(); return true;
}
document.addEventListener('click', e => { const b = e.target.closest('button[data-act="wear"]'); if (b) wearTap(b.dataset.n); });

// ---------- アルバム（とった しゃしんを 1倍で のこす。保存データとは べつの 場所） ----------
const albumKey = () => `muse-room/${S.roomId}/album`;
function albumList() { try { return JSON.parse(store.get(albumKey()) || '[]'); } catch (e) { return []; } }
function addAlbum(url) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = img.width / 2; c.height = img.height / 2; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, c.width, c.height);
    const L = albumList(), max = (CMD.album && CMD.album.max) || 12; L.unshift({ t: now(), src: c.toDataURL('image/png') }); while (L.length > max) L.pop();
    if (L.length === max - 1) toast(`アルバムは あと 1まい。つぎから ふるい しゃしんが きえるよ`); else if (L.length === max) toast('アルバムが いっぱい。ふるい しゃしんから きえるよ');
    for (;;) { try { store.set(albumKey(), JSON.stringify(L)); break; } catch (e) { if (L.length <= 1) break; L.pop(); } } // いっぱいなら ふるい ものから けす
  };
  img.src = url;
}
function openAlbum(i) {
  const L = albumList(), max = (CMD.album && CMD.album.max) || 12;
  if (i !== undefined && L[i]) {
    const p = L[i], d = new Date(p.t);
    return openOv(`<div class="card"><img src="${p.src}" alt="しゃしん"></div><div class="win t12">${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} の しゃしん</div>
      <div class="row" style="gap:8px"><a class="win btn" href="${p.src}" download="${esc(spaceName())}.png" style="text-decoration:none;color:inherit"><span class="row t16">${ic('icon_save', 's')}ほぞん</span></a><button class="win btn" data-act="album-del" data-i="${i}"><span class="row t16 nw">${ic('icon_trash', 's')}${albDel.i === i && now() - albDel.t < 5000 ? 'もういちど' : 'けす'}</span></button><button class="win btn" data-act="album"><span class="row t16">${ic('icon_back', 's')}もどる</span></button></div>`, 'photo modal');
  }
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px;max-height:100%;min-height:0"><div class="row t16 nw">${ic('icon_album', 's')}アルバム <span class="t12 sub">${L.length}/${max}まい</span></div>
    <div style="flex:1;min-height:0;overflow:auto">${L.length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${L.map((p, j) => `<button data-act="album-open" data-i="${j}" style="border:2px solid #C9A57A;background:#FFF8E8;padding:2px"><img src="${p.src}" style="width:100%;image-rendering:pixelated;display:block" alt=""></button>`).join('')}</div>` : '<div class="t12 sub">まだ しゃしんが ないよ。「カメラ」で とってね</div>'}</div>
    <div class="t12 sub">${max}まいを こえたら ふるい ものから きえるよ</div>
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'modal');
}
let albDel = { i: -1, t: 0 };
// けすは 2かい おす（1かいめで「もういちど」。5びょう いないに もう いちど で けす）
function delAlbum(i) { if (albDel.i !== i || now() - albDel.t > 5000) { albDel = { i, t: now() }; return openAlbum(i); } albDel = { i: -1, t: 0 }; const L = albumList(); L.splice(i, 1); try { store.set(albumKey(), JSON.stringify(L)); } catch (e) { } openAlbum(); }

// ---------- おと（WebAudio で その場で つくる。はじめは オフ） ----------
let actx = null, bgmT = 0, rainNode = null; const sfxLog = [];
function ac(force) {
  if (!force && !S.settings.sound && !S.settings.bgm) return null;
  if (!actx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { actx = new A(); } catch (e) { return null; } }
  if (actx.state === 'suspended') actx.resume().catch(() => {}); return actx;
}
function tone(c, f, t, d, type = 'square', v = .04, f2) { const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.linearRampToValueAtTime(f2, t0 + d); g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + d + .02); }
function noiseBuf(c, d) { const n = Math.floor(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1; return b; }
function noise(c, t, d, v = .05, fq = 2000, type = 'bandpass') { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t; s.buffer = noiseBuf(c, d); fl.type = type; fl.frequency.value = fq; g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(.0001, t0 + d); s.connect(fl).connect(g).connect(c.destination); s.start(t0); }
const SFX = {
  coin: c => { tone(c, 988, 0, .07); tone(c, 1319, .07, .14); },
  eat: c => [0, .12, .24].forEach(t => noise(c, t, .06, .08, 1800)),
  purr: c => { for (let i = 0; i < 6; i++) noise(c, i * .09, .08, .06, 140, 'lowpass'); },
  mew: c => tone(c, 700, 0, .25, 'triangle', .05, 950),
  music: c => [523, 659, 784, 659, 587, 698, 880, 784].forEach((f, i) => tone(c, f, i * .22, .2, 'triangle', .04)),
  page: c => noise(c, 0, .18, .04, 3500, 'highpass'),
  warm: c => [0, .2, .45].forEach(t => noise(c, t, .15, .03, 500, 'lowpass')),
  splash: c => noise(c, 0, .3, .06, 2500),
  water: c => [0, .1, .2].forEach(t => noise(c, t, .12, .04, 4000)),
  level: c => [523, 659, 784, 1047].forEach((f, i) => tone(c, f, i * .1, .18, 'square', .04)),
  shutter: c => { noise(c, 0, .05, .1, 3000); noise(c, .08, .05, .08, 2000); },
  pop: c => tone(c, 600, 0, .1, 'square', .04, 900),
  miss: c => tone(c, 320, 0, .16, 'square', .035, 170),
  tick: c => [0, .5].forEach(t => tone(c, 1500, t, .03, 'square', .03)),
};
function sfx(k) { sfxLog.push(k); if (sfxLog.length > 40) sfxLog.shift(); if (!S.settings.sound) return; const c = ac(); if (!c || !SFX[k]) return; try { SFX[k](c); } catch (e) { } }
function toggleSound(k) { S.settings[k] = !S.settings[k]; if (S.settings[k]) ac(true); bgmT = 0; save(); openSettings(); if (k === 'sound' && S.settings.sound) sfx('pop'); }
// BGM：時間帯で 高さを かえた ペンタトニックを 1小節ずつ。あめの 日は あまおとも ながす（おと オンの とき）
function audioTick() {
  const c = actx; if (!c || c.state !== 'running') return;
  if (S.settings.bgm && c.currentTime >= bgmT - .1) {
    const base = { あさ: 392, ひる: 440, ゆうがた: 349, よる: 294 }[band()], sc = [0, 2, 4, 7, 9, 12], st = Math.max(bgmT, c.currentTime + .05), t = st - c.currentTime;
    tone(c, base / 2, t, 1.9, 'triangle', .025);
    for (let i = 0; i < 4; i++) if (Math.random() < .8) tone(c, base * Math.pow(2, pick(sc) / 12), t + i * .5, .45, 'triangle', .018);
    bgmT = st + 2;
  }
  const want = S.settings.sound && (weather() || {}).fall === 'rain' && ui.mode !== 'setup' && !document.hidden;
  if (want && !rainNode) { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf(c, 2); s.loop = true; fl.type = 'lowpass'; fl.frequency.value = 1200; g.gain.value = .015; s.connect(fl).connect(g).connect(c.destination); s.start(); rainNode = s; }
  if (!want && rainNode) { try { rainNode.stop(); } catch (e) { } rainNode = null; }
}

// ---------- あそびに いく（カード：住人の なまえ・いろ・スペースの アドレス。うけとった へやに 3分 あそびに くる） ----------
let gst = null;
const b64e = t => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = t => decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))));
function makeCard() { const pl = paletteOf(R().avatar); return { v: 1, id: S.roomId, name: nm(), species: CH.species, palette: pl ? [pl.main, pl.sub, pl.accent] : Object.keys(((CH.variants || []).find(v => v.recolor) || {}).recolor || {}).slice(0, 3), space: location.href.split('#')[0], gift: (CMD.visit && CMD.visit.gift && CMD.visit.gift.treat) || 'treat_niboshi' }; }
const cardCode = () => b64e(JSON.stringify(makeCard()));
const CARD_MAX = 4000; // カードの もじの さいだい（それより 長い ぶんは よまない）
function parseCard(raw) {
  if (raw && typeof raw === 'object') return raw.v === 1 && typeof raw.name === 'string' ? raw : null;
  const t = String(raw || '').slice(0, CARD_MAX), m = t.match(/visit=([\w-]+)/) || t.match(/([A-Za-z0-9_-]{24,})/); if (!m) return null;
  try { const c = JSON.parse(b64d(m[1])); return c && c.v === 1 && typeof c.name === 'string' && typeof c.id === 'string' ? c : null; } catch (e) { return null; }
}
const sampleCard = () => ({ v: 1, id: 'room_sample_momo', name: 'モモ', species: 'ねこ', palette: ['#E8A0B4', '#FBE3EA', '#9C5A6E'], gift: 'treat_sasami' });
function openCard() {
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px"><div class="row t16 nw">${ic('icon_visit', 's')}あそびに いく カード（カードを おくる）</div>
    <div class="t12">ともだちに この カードを おくると、${esc(nm())}が ともだちの へやへ あそびに いくよ。ともだちは じぶんの スペースの「こうりゅう → カードを うけとる」に はりつけてね。おたがいに フレンドに なるよ</div>
    <textarea readonly class="input" style="height:76px;font-size:11px;line-height:14px;word-break:break-all;resize:none">${esc(cardCode())}</textarea>
    <div class="row" style="gap:8px"><button class="win hot btn" data-act="visit-share"><span class="row t16">${ic('icon_share', 's')}おくる</span></button><button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div></div>`, 'modal');
}
async function shareCard() {
  const text = `${nm()}が あそびに いきたいって！ Muse スペースの「こうりゅう → カードを うけとる」に はってね\n${cardCode()}`;
  try { await navigator.share({ title: spaceName(), text }); } catch (e) { try { await navigator.clipboard.writeText(text); toast('カードを コピーしたよ'); } catch (e2) { toast('カードの もじを コピーしてね'); } }
}
// リンク（#visit=）で とどいた カードは、うけとる まえに きく（しらない リンクで かってに フレンドが ふえない ように）
let linkCard = null;
function askLinkCard(raw) {
  const c = parseCard(raw); if (!c) return toast('カードが よめなかったよ');
  if (c.id === S.roomId || isBlocked(c.id)) return takeCard(c);
  linkCard = c; const sp = String(c.species || '').slice(0, 12);
  openOv(`<div class="win" id="linkCard" style="display:flex;flex-direction:column;gap:8px"><div class="row t16 nw">${ic('icon_visit', 's')}カードが とどいたよ</div>
    <div class="row" style="gap:8px"><span class="sw">${(Array.isArray(c.palette) ? c.palette : []).filter(isHex).slice(0, 3).map(x => `<i style="background:${x}"></i>`).join('')}</span><span class="t16 nw" style="overflow:hidden;text-overflow:ellipsis">${esc(String(c.name).slice(0, 10))}${sp ? `（${esc(sp)}）` : ''}</span></div>
    <div class="t12">うけとると フレンドに なって、あそびに くるよ。しらない 人の カードは うけとらないでね</div>
    <div class="row" style="gap:8px"><button class="win hot btn" data-act="link-take"><span class="t16">▶ うけとる</span></button><button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}うけとらない</span></button></div></div>`, 'modal');
}
function openReceive() {
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:8px"><div class="row t16 nw">${ic('icon_visit', 's')}カードを うけとる</div>
    <div class="t12">ともだちから とどいた カードの もじを はりつけてね。おくって くれた ともだちと フレンドに なって、${(CMD.visit && CMD.visit.stay_min) || 3}ぷん あそびに くるよ</div>
    <textarea id="cardIn" class="input" style="height:76px;font-size:11px;line-height:14px;word-break:break-all;resize:none" placeholder="ここに はりつける"></textarea>
    <div class="row" style="gap:8px"><button class="win hot btn" data-act="visit-take"><span class="t16">▶ うけとる</span></button><button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>
    <button class="chip" data-act="visit-sample">しさくばん：サンプルの カードで ためす</button></div>`, 'modal');
}
function takeCard(raw) {
  const c = parseCard(raw); if (!c) return toast('カードが よめなかったよ');
  closeOv(); if (ui.mode !== 'view' && ui.mode !== 'menu') return say('いまは うけとれないよ');
  if (c.id === S.roomId) return say('じぶんの カードだよ。ともだちに おくってね');
  if (isBlocked(c.id)) return say('この カードは うけとらない ように しているよ（こうりゅう → フレンド で とける）');
  const fresh_ = !S.friends.some(f => f.id === c.id); addFriend(c); if (fresh_) toast(`${String(c.name).slice(0, 10)}と フレンドに なった！`);
  const off = visitOff(c); if (off) return say(off);
  visitsToday().ids.push(c.id); startVisit(c); return true;
}
function startVisit(c) {
  const t = entryTile(), pal = (Array.isArray(c.palette) ? c.palette : []).filter(isHex);
  gst = { id: c.id, name: String(c.name).slice(0, 10), species: String(c.species || '').slice(0, 12), palette: pal.length ? pal : ['#A89B8D'], gift: c.gift, a: t[0] + .5, b: t[1] + .5, pose: 'idle', flip: false, path: [], wait: 1.5, until: now() + ((CMD.visit && CMD.visit.stay_min) || 3) * 60000 };
  ui.mode = 'view'; render(); sfx('mew'); say(`${gst.name}が あそびに きた！`); dlog('visit', gst.name);
  S.guests = [{ id: gst.id, name: gst.name, species: gst.species, date: dayKey(), palette: gst.palette }, ...S.guests.filter(g => g.id !== gst.id)].slice(0, 20); addFriend(c); friendPts(gst.id, FR().pts.visit); save();
  if (here() && !outNow() && res.pose !== 'sleep') { res.path = []; res.job = null; res.on = null; res.z = 0; bubble('bubble_surprise', 1.5); const ga = Math.floor(gst.a), gb = Math.floor(gst.b); goTo((a, b) => { const d = Math.abs(a - ga) + Math.abs(b - gb); return d >= 1 && d <= 2; }, () => { face(gst ? gst.a : res.a, gst ? gst.b : res.b); res.pose = 'happy'; res.wait = 3; bubble('bubble_heart', 3); if (gst) say(`${nm()}と ${gst.name}は なかよく あいさつした。`); }); }
}
function tickGuest(dt) {
  const g = gst;
  if (now() > g.until && !g.path.length) return endVisit();
  if (g.path.length) {
    const [ta, tb] = g.path[0], da = ta - g.a, db = tb - g.b, d = Math.hypot(da, db), v = 1.2 * dt, dx = da - db; if (Math.abs(dx) > .05) g.flip = dx < 0;
    if (d <= v) { g.a = ta; g.b = tb; g.path.shift(); if (!g.path.length) { g.pose = 'idle'; g.wait = rnd(2, 5); } } else { g.a += da / d * v; g.b += db / d * v; }
    g.fr = (g.fr || 0) + dt; if (g.path.length) g.pose = Math.floor(g.fr * 4) % 2 ? 'walk_2' : 'walk_1'; return;
  }
  if ((g.wait -= dt) > 0) return;
  if (Math.random() < .5) { const bl = blockedSet(), [ra, rb] = tileOf(res.a, res.b); for (let i = 0; i < 20 && !g.path.length; i++) { const a = Math.floor(rnd(0, 8)), b = Math.floor(rnd(0, 8)); if (bl.has(a + ',' + b) || (a === ra && b === rb)) continue; const p = bfs(tileOf(g.a, g.b), (x, y) => x === a && y === b); if (p) g.path = p.slice(1).map(([x, y]) => [x + .5, y + .5]); } if (!g.path.length) g.wait = 2; }
  else { g.pose = pick(['idle', 'sit', 'happy']); g.wait = rnd(3, 6); if (Math.random() < .3 && ui.mode === 'view') say(`${g.name}は ${pick(['へやを きょろきょろ みている', 'たのしそうに している', `${nm()}の ほうを みている`])}。`); }
}
function endVisit() {
  const g = gst; if (!g) return; gst = null;
  const [ta, tb] = tileOf(g.a, g.b), bl = blockedSet(), gift = M[g.gift] && cmd('feed').items.some(i => i.image === g.gift) ? g.gift : 'treat_niboshi', it = cmd('feed').items.find(i => i.image === gift);
  if (!bl.has(ta + ',' + tb) && !S.treats.some(t => t.a === ta && t.b === tb)) S.treats.push({ id: 'tr' + now(), name: gift, a: ta, b: tb, z: 0, until: now() + 3600e3, item: it ? it.id : 'niboshi', gift: true });
  earn((CMD.visit && CMD.visit.gift && CMD.visit.gift.coins) || 10);
  say(`${g.name}は おみやげを おいて かえっていった。`); save();
}
const gCache = {};
function guestSrc(n) { // しさくばんは 住人の 絵を おきゃくさんの いろで ぬりかえる（ほんとうの スペースでは カードの space から その こ の 絵を よむ）
  const g = gst, k = n + '|' + g.id + g.palette.join(''); if (gCache[k]) return gCache[k];
  const keys = Object.keys(((CH.variants || []).find(v => v.recolor) || {}).recolor || {}), [m1, s1, a1] = [g.palette[0], g.palette[1] || g.palette[0], g.palette[2] || shade(g.palette[0], .6)];
  const to = [m1, shade(m1, .86), s1, shade(a1, .8)], map = {}; keys.forEach((c, i) => { if (to[i]) map[c] = to[i]; });
  return (gCache[k] = IM[n].el ? recolor(IM[n].el, map) : IM[n].src);
}
function openGuestbook() {
  openOv(`<div class="win" style="display:flex;flex-direction:column;gap:6px;max-height:100%;overflow:auto"><div class="row t16 nw">${ic('icon_diary', 's')}おきゃくさん ノート</div>
    ${S.guests.length ? S.guests.map(g => `<div class="row t12" style="border-top:2px dashed #C9A57A;padding-top:4px"><span class="sw">${(g.palette || []).filter(isHex).map(c => `<i style="background:${c}"></i>`).join('')}</span><span style="flex:1" class="nw">${esc(g.name)}${g.species ? `（${esc(g.species)}）` : ''}</span><span class="sub">${esc(String(g.date).split('-').slice(1).join('/'))}</span></div>`).join('') : '<div class="t12 sub">まだ だれも きていないよ。「カードを おくる」で カードを おくりあおう</div>'}
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'modal');
}

// ---------- こうりゅう：フレンド（S.friends。カードを うけとった こ・あそびに きた こ。data/commands.json の friends） ----------
const FR = () => Object.assign({ max: 30, pts: { visit: 1, play: 1 }, levels: [1, 3, 6, 10, 15] }, CMD.friends || {});
const frLevel = f => FR().levels.filter(p => (f.pts || 0) >= p).length;
const frHearts = f => `<span class="row nw" style="gap:1px" aria-label="なかよし ${frLevel(f)}">${FR().levels.map((_, i) => `<span style="opacity:${i < frLevel(f) ? 1 : .25}">${ic('icon_heart', 'xs')}</span>`).join('')}</span>`;
const isBlocked = id => (S.blocked || []).some(x => x.id === id);
function addFriend(c) {
  if (!c || c.id === S.roomId || isBlocked(c.id)) return null;
  const old = S.friends.find(f => f.id === c.id), pal = (Array.isArray(c.palette) ? c.palette : []).filter(isHex);
  const f = { id: c.id, name: String(c.name).slice(0, 10), species: String(c.species || '').slice(0, 12), palette: pal.length ? pal : ['#A89B8D'], gift: c.gift, space: typeof c.space === 'string' ? c.space : '', since: old ? old.since : dayKey(), pts: old ? old.pts || 0 : 0 };
  S.friends = [f, ...S.friends.filter(x => x.id !== c.id)].slice(0, FR().max); save(); return f;
}
const friendPts = (id, p) => { const f = S.friends.find(x => x.id === id); if (!f) return; const lv = frLevel(f); f.pts = (f.pts || 0) + p; if (frLevel(f) > lv) toast(`${f.name}と もっと なかよく なった！`); save(); };
const visitsToday = () => S.visitsToday && S.visitsToday.date === dayKey() ? S.visitsToday : (S.visitsToday = { date: dayKey(), ids: [] });
// よべるか（だめな ときは りゆう）。カードを うけとる・フレンドから よぶ の どちらも これで きめる
function visitOff(c) {
  const V = visitsToday(), per = (CMD.visit && CMD.visit.per_day) || 3;
  if (gst) return gst.id === c.id ? `${c.name}は いま あそびに きているよ` : `いまは ${gst.name}が あそびに きているよ`;
  if (V.ids.includes(c.id)) return `${c.name}は きょうは もう あそびに きたよ。また あしたね`;
  if (V.ids.length >= per) return `おきゃくさんは 1日 ${per}にん まで。また あしたね`;
  return '';
}
function friendBlock(id, name) {
  if (!id || isBlocked(id)) return;
  S.friends = S.friends.filter(x => x.id !== id); S.blocked = [{ id, name: String(name || '').slice(0, 10), date: dayKey() }, ...S.blocked].slice(0, BLOCK_MAX); save();
  openFriends(`${name}の カードを もう うけとらない ように した`);
}
function friendUnblock(id) { const b = S.blocked.find(x => x.id === id); S.blocked = S.blocked.filter(x => x.id !== id); save(); openFriends(b ? `${b.name}の ブロックを といた` : ''); }
const BLOCK_MAX = 100;
// msg：下に 出す ことば。blk：けした ばかりの こ（「ブロックする」を 出す）
function openFriends(msg = '', blk = null) {
  const L = S.friends, B = S.blocked || [];
  openOv(`<div class="win" id="friends" style="display:flex;flex-direction:column;gap:6px;max-height:100%;overflow:auto"><div class="row t24 nw" style="gap:8px">${ic('icon_friends')}フレンド</div>
    <div class="t12 sub">よぶと ${(CMD.visit && CMD.visit.stay_min) || 3}ぷん あそびに くるよ（1日 ${(CMD.visit && CMD.visit.per_day) || 3}にん まで）。きた おきゃくさんを タップすると いっしょに あそぶよ</div>
    ${L.length ? L.map(f => { const off = visitOff(f); return `<div class="row" data-friend="${esc(f.id)}" style="gap:6px;border-top:2px dashed #C9A57A;padding-top:6px;min-width:0"><span class="sw">${f.palette.map(c => `<i style="background:${c}"></i>`).join('')}</span>
      <span style="flex:1;min-width:0"><span class="t16 nw" style="display:block;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</span>${frHearts(f)}</span>
      <button class="win btn${off ? '' : ' hot'}" data-act="friend-call" data-id="${esc(f.id)}" style="width:auto;flex:none;padding:0 12px;min-height:40px"${off ? ` aria-disabled="true"` : ''}><span class="row t16 nw">${off ? (gst && gst.id === f.id ? 'きてる' : 'また あした') : '▶ よぶ'}</span></button>
      <button class="win btn" data-act="friend-del" data-id="${esc(f.id)}" aria-label="${esc(f.name)}を けす" style="width:40px;flex:none;min-height:40px">${ic('icon_trash', 's')}</button></div>`; }).join('')
      : '<div class="t12 sub" style="border-top:2px dashed #C9A57A;padding-top:6px">まだ フレンドが いないよ。「カードを おくる」「カードを うけとる」で カードを こうかんしよう</div>'}
    <div class="t12" id="frMsg" aria-live="polite" style="min-height:15px">${esc(msg)}</div>
    ${blk ? `<button class="chip" data-act="friend-block" data-id="${esc(blk.id)}" data-name="${esc(blk.name)}">${ic('icon_close', 'xs')}${esc(blk.name)}を ブロック（カードを もう うけとらない）</button>` : ''}
    ${B.length ? `<details class="t12 sub" id="blocked"><summary>ブロック中（${B.length}にん）</summary>${B.map(x => `<div class="row" style="gap:6px;margin-top:4px"><span class="nw" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(x.name || '…')}</span><button class="chip" data-act="friend-unblock" data-id="${esc(x.id)}">とく</button></div>`).join('')}</details>` : ''}
    <button class="win btn" data-act="close-ov"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`, 'modal');
}
let frDel = { id: null, t: 0 };
function friendCall(id) {
  const f = S.friends.find(x => x.id === id); if (!f) return;
  const off = visitOff(f); if (off) return openFriends(off);
  closeOv(); visitsToday().ids.push(f.id); startVisit({ ...f, v: 1 });
}
function friendDel(id) {
  const f = S.friends.find(x => x.id === id); if (!f) return;
  if (frDel.id !== id || now() - frDel.t > 5000) { frDel = { id, t: now() }; return openFriends(`${f.name}を フレンドから けす？ もう いちど おすと けすよ`); }
  frDel = { id: null, t: 0 }; S.friends = S.friends.filter(x => x.id !== id); save(); openFriends(`${f.name}を けした`, { id: f.id, name: f.name });
}
// おきゃくさんを タップ：いっしょに あそぶ（1かいの あそびに くる で 1かい なかよし ポイント）
function playGuest() {
  const g = gst; if (!g) return;
  g.pose = 'happy'; g.wait = 2.5; g.path = []; sfx('pop');
  if (here() && !outNow() && res.pose !== 'sleep' && !res.path.length) { face(g.a, g.b); res.pose = 'happy'; res.wait = 2.5; res.job = null; bubble('bubble_heart', 2.5); }
  if (g.played) return say(`${g.name}は ${nm()}と たのしそうに している。`);
  g.played = true; friendPts(g.id, FR().pts.play); applyEffect({ play: -10, affection: 1 }); dlog('friend', g.name);
  say(`${nm()}と ${g.name}は いっしょに あそんだ！`); save();
}

// ---------- おでかけ：おつかい（S.errand。住人が しばらく いなくなって、コインや みつけたものを もって かえる） ----------
const OUT = () => CMD.outing || {};
const outNow = () => !!(S && S.errand && S.errand.until);
const errandLeft = () => Math.max(1, Math.ceil((S.errand.until - now()) / 60000));
function startErrand(it) {
  if (outNow()) return say(`${nm()}は おつかいに いっているよ。あと ${errandLeft()}ぷん`);
  if (!here()) return say(`${nm()}は ${roomName(R().roomNo)}に いるよ`);
  if (res.pose === 'sleep' || R().sleeping) return say(`${nm()}は ねている。おきてからに しよう`);
  const E = OUT().errand || { min: 3 };
  applyEffect(it.effect || {}); S.errand = { until: now() + E.min * 60000, from: now() };
  Object.assign(res, { path: [], job: null, on: null, z: 0, hop: null, bubble: null });
  ui.mode = 'view'; render(); sfx('pop'); dlog('errand');
  say(`${nm()}は おつかいに でかけた。${E.min}ぷんで かえって くるよ`); save();
}
function errandTick() { if (outNow() && now() >= S.errand.until && ui.mode !== 'setup') errandBack(); renderTag(); }
function errandBack() {
  const E = OUT().errand || { coins: [5, 15], find: 0, finds: [] }; S.errand = null;
  const [c0, c1] = E.coins || [5, 15], coins = Math.round(c0 + Math.random() * (c1 - c0));
  const left = (E.finds || []).filter(n => M[n] && !S.found.includes(n)), found = left.length && Math.random() < (E.find || 0) ? pick(left) : null;
  if (found) S.found.push(found);
  W().coins += coins; renderTop();
  R().roomNo = S.here; const t = entryTile(); Object.assign(res, { a: t[0] + .5, b: t[1] + .5, z: 0, on: null, path: [], job: null, pose: 'happy', wait: 3 }); R().sleeping = false; bubble('bubble_heart', 3); sfx('coin');
  dlog('errand_back', found || ''); save();
  say(`${nm()}が おつかいから かえって きた！`);
  if ((ui.mode !== 'view' && ui.mode !== 'menu') || ov.classList.contains('on')) return toast(`${nm()}が かえって きた！ コイン +${coins}${found ? `・${M[found].label}` : ''}`);
  openOv(`<div class="win" id="errandBack" style="display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center"><div class="row t24 nw" style="gap:8px">${ic('icon_basket')}ただいま！</div>
    <div class="row t16 nw" style="gap:4px">${ic(CMD.coins.icon, 's')}+${coins}</div>
    ${found ? `<img src="${srcOf(found)}" style="height:${M[found].h * 2}px;image-rendering:pixelated" alt=""><div class="t16">${esc(M[found].label)}を みつけた！</div><div class="t12 sub">もようがえに ならんだよ</div>` : '<div class="t12 sub">きょうは コインを ひろって きたよ</div>'}
    <button class="win btn" data-act="close-ov" style="width:100%"><span class="row t16">${ic('icon_check', 's')}よかったね</span></button></div>`, 'modal');
}

// ---------- おでかけの ミニゲーム（さんぽ・つり）：オーバーレイの canvas（192×108 ドット）で あそぶ ----------
const mg = { on: null, it: null, t: 0, raf: 0, last: 0, res: null };
const MGW = 192, MGH = 108;
const imgCache = {};
const imgOf = src => imgCache[src] || (imgCache[src] = Object.assign(new Image(), { crossOrigin: 'anonymous', src }));
function mgOpen(kind, it) {
  if (outNow()) return say(`${nm()}は おつかいに いっているよ。あと ${errandLeft()}ぷん`);
  ui.mode = 'view'; ui.hold = true; render();
  mg.on = kind; mg.it = it; mg.t = 0; mg.last = 0; mg.res = null; mg.coins = 0; mg.capped = mgCapped();
  const tip = (kind === 'walk' ? 'タップで ジャンプ！ いしと みずたまりを よけて コインを ひろおう' : 'うきが しずんだら すぐ タップ！') + (mg.capped ? `（きょうの コインは おしまい。あそぶ ことは できるよ）` : '');
  openOv(`<div class="win" id="mg" style="display:flex;flex-direction:column;gap:6px;padding:8px"><div class="row" style="justify-content:space-between"><span class="row t16 nw" style="gap:6px">${ic(it.icon, 's')}${esc(it.label)}</span><span class="row t16 nw" id="mgHud" style="gap:4px"></span></div>
    <canvas id="mgCv" width="${MGW}" height="${MGH}" data-act="mg-tap" style="width:100%;aspect-ratio:${MGW}/${MGH};image-rendering:pixelated;border:2px solid #C9A57A;touch-action:none;display:block"></canvas>
    <div class="t12 sub" id="mgTip" style="min-height:30px">${tip}</div><div id="mgEnd"><button class="win btn" data-act="mg-quit"><span class="row t16">${ic('icon_close', 's')}やめる</span></button></div></div>`, 'light');
  const cv = $('#mgCv'); cv.addEventListener('pointerdown', e => { e.preventDefault(); mgTap(); });
  if (kind === 'walk') walkInit(); else fishInit();
  cancelAnimationFrame(mg.raf); mg.raf = requestAnimationFrame(mgLoop);
}
function mgLoop(t) {
  if (!mg.on || !$('#mgCv')) { mg.on = null; return; }
  const dt = Math.min(.05, (t - (mg.last || t)) / 1000) * (ui.fast || 1); mg.last = t;
  if (!mg.res) { mg.t += dt; if (mg.on === 'walk') walkTick(dt); else fishTick(dt); }
  const x = $('#mgCv').getContext('2d'); x.imageSmoothingEnabled = false; if (mg.on === 'walk') walkDraw(x); else fishDraw(x);
  mg.raf = requestAnimationFrame(mgLoop);
}
function mgTap() { if (!mg.on || mg.res) return; if (mg.on === 'walk') walkJump(); else fishTap(); }
function mgSky(x, h) { // 空：いまの 時間帯と 天気の いろ。くもが ゆっくり ながれる
  const b = band(), wx = weather(), night = b === 'よる', c = wx && wx.sky ? wx.sky[night ? 'night' : 'day'] : b === 'ひる' ? SKYC : SKY[b];
  x.fillStyle = c[0]; x.fillRect(0, 0, MGW, h); x.fillStyle = c[1]; x.fillRect(0, h * .45, MGW, h); x.fillStyle = c[2]; x.fillRect(0, h * .75, MGW, h);
  x.fillStyle = night ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.85)';
  for (let i = 0; i < 3; i++) { const cx = Math.round(((i * 71 + 20 - mg.t * (3 + i)) % (MGW + 40) + MGW + 40) % (MGW + 40)) - 20, cy = 8 + i * 9; x.fillRect(cx, cy, 16, 3); x.fillRect(cx + 3, cy - 2, 8, 2); }
  if (wx && wx.fall) { x.fillStyle = wx.fall === 'snow' ? '#FFFFFF' : 'rgba(255,255,255,.6)'; for (let i = 0; i < 24; i++) { const px = (i * 37) % MGW, py = Math.round((i * 23 + mg.t * (wx.fall === 'snow' ? 12 : 90)) % h); x.fillRect(px, py, 1, wx.fall === 'snow' ? 1 : 3); } }
}
const drawImg = (x, n, px, py, flip, src) => { const m = M[n], I = imgOf(src || srcOf(n)); if (!I.complete || !I.naturalWidth) return; if (flip) { x.save(); x.translate(Math.round(px) + m.w, Math.round(py)); x.scale(-1, 1); x.drawImage(I, 0, 0, m.w, m.h); x.restore(); } else x.drawImage(I, Math.round(px), Math.round(py), m.w, m.h); };
function mgHud(h) { const el = $('#mgHud'); if (el && el.innerHTML !== h) el.innerHTML = h; }
// コインが もらえる ミニゲームの かいすう（さんぽ・つり あわせて 1日 outing.coin_plays かい）
const mgDay = () => S.mgDay && S.mgDay.date === dayKey() ? S.mgDay : (S.mgDay = { date: dayKey(), n: 0 });
const mgCapped = () => mgDay().n >= (OUT().coin_plays || 3);
function mgFinish(lines, score) {
  const it = mg.it, gain = mg.capped ? 0 : mg.coins; mg.res = { lines }; mg.eff = perfEff(it.effect, score);
  if (!mg.capped) mgDay().n++;
  if (mg.capped) lines += `<br><span class="t12">コインが もらえるのは 1日 ${OUT().coin_plays || 3}かい まで。また あしたね</span>`;
  applyEffect(mg.eff); if (gain) { W().coins += gain; renderTop(); sfx('coin'); } dlog(mg.on); save();
  const ps = Object.entries(mg.eff).filter(([k]) => gOf(k) || k === 'affection').map(([k, v]) => { const g = gOf(k); return [k, g && g.invert ? -v : v]; });
  const chip = (n, v) => `<span class="row nw" style="gap:2px">${ic(n, 's')}${v}</span>`;
  const up = ps.filter(([, v]) => v > 0).map(([k, v]) => chip(gOf(k) ? gOf(k).icon : AFF_ICON(), '+' + v)).concat(gain ? [chip(CMD.coins.icon, '+' + gain)] : []), dn = ps.filter(([, v]) => v < 0).map(([k, v]) => chip(gOf(k).icon, '−' + Math.abs(v)));
  $('#mgTip').innerHTML = `<div class="t16" style="text-align:center">${lines}</div>`;
  $('#mgEnd').innerHTML = `<div class="row t16 nw sub" style="justify-content:center;gap:14px">${up.join('')}</div><div class="row t16 nw low" style="justify-content:center;gap:14px;min-height:20px">${dn.join('')}</div>
    <div class="row" style="gap:10px;margin-top:6px"><button class="win hot btn" data-act="mg-again"><span class="t16 nw">▶ もういっかい</span></button><button class="win btn" data-act="mg-quit"><span class="row t16 nw">${ic('icon_check', 's')}かんりょう</span></button></div>`;
}
function mgQuit() { const was = mg.on; mg.on = null; cancelAnimationFrame(mg.raf); closeOv(); ui.hold = false; res.wait = 1; if (was && !mg.res && mg.t > 1) say('とちゅうで やめた。'); else say(idleMsg()); render(); }
function mgAgain() { const it = mg.it, off = itemOff(it); if (off) { mgQuit(); return say(off); } mgOpen(mg.on, it); }

// さんぽ：よこに すすむ。タップで ジャンプ。いし・みずたまりに あたると つまずく（すこし とまる）。コインを ひろう
const GROUND = 92;
const wk = { y: 0, vy: 0, x: 0, obs: [], coins: [], bush: [], trip: 0, trips: 0, spawn: 0 };
function walkInit() { Object.assign(wk, { y: 0, vy: 0, x: 0, obs: [], coins: [], bush: [0, 70, 150].map(v => ({ x: v })), trip: 0, trips: 0, spawn: 1.2 }); mgHud(''); }
function walkJump() { if (wk.y === 0 && wk.trip <= 0) { wk.vy = 150; sfx('pop'); } }
function walkTick(dt) {
  const W_ = OUT().walk || { sec: 20, coin: 2 }, sp = wk.trip > 0 ? 18 : 62 + mg.t * 1.5;
  if (wk.trip > 0) wk.trip -= dt;
  wk.x += sp * dt; if (wk.y > 0 || wk.vy > 0) { wk.vy -= 420 * dt; wk.y = Math.max(0, wk.y + wk.vy * dt); if (wk.y === 0) wk.vy = 0; }
  for (const o of wk.obs) o.x -= sp * dt; for (const c of wk.coins) c.x -= sp * dt; for (const b of wk.bush) { b.x -= sp * .4 * dt; if (b.x < -24) b.x += 230; }
  wk.obs = wk.obs.filter(o => o.x > -24); wk.coins = wk.coins.filter(c => c.x > -16 && !c.got);
  if ((wk.spawn -= dt) <= 0 && mg.t < W_.sec - 1.5) {
    wk.spawn = rnd(1.1, 1.9); const r = Math.random();
    if (r < .65) { const n = Math.random() < .55 ? 'mg_rock' : 'mg_puddle'; wk.obs.push({ n, x: MGW + 4 }); if (Math.random() < .6) wk.coins.push({ x: MGW + 4 + M[n].w / 2 - 6, y: GROUND - 40 }); }
    else for (let i = 0; i < 3; i++) wk.coins.push({ x: MGW + 4 + i * 14, y: GROUND - 14 - (i === 1 ? 6 : 0) });
  }
  const px0 = 22 + 10, px1 = 22 + 30, top = GROUND - wk.y;
  for (const o of wk.obs) { const m = M[o.n]; if (!o.hit && o.x < px1 - 2 && o.x + m.w > px0 + 2 && top > GROUND - m.h + 2) { o.hit = true; wk.trip = .7; wk.trips++; sfx('miss'); } }
  for (const c of wk.coins) if (!c.got && c.x + 12 > px0 && c.x < px1 && c.y + 12 > top - 22 && c.y < top) { c.got = true; if (!mg.capped) { mg.coins += W_.coin; sfx('coin'); } }
  mgHud(`${ic(CMD.coins.icon, 'xs')}${mg.coins}　のこり ${Math.max(0, Math.ceil(W_.sec - mg.t))}`);
  if (mg.t >= W_.sec) mgFinish(`さんぽ おしまい！ つまずいた ${wk.trips}かい`, 1 - wk.trips / 4);
}
function walkDraw(x) {
  mgSky(x, GROUND); for (const b of wk.bush) drawImg(x, 'mg_bush', b.x, GROUND - 13);
  x.fillStyle = '#8FCB86'; x.fillRect(0, GROUND - 2, MGW, 4); x.fillStyle = '#E3C79A'; x.fillRect(0, GROUND + 2, MGW, MGH - GROUND); x.fillStyle = '#D2B07A';
  for (let i = 0; i < 12; i++) x.fillRect(Math.round(((i * 37 - wk.x) % MGW + MGW) % MGW), GROUND + 6 + (i % 3) * 4, 3, 1);
  for (const o of wk.obs) drawImg(x, o.n, o.x, GROUND - M[o.n].h + 2);
  for (const c of wk.coins) drawImg(x, CMD.coins.icon, c.x, c.y);
  const n = wk.trip > 0 ? poseImg('idle') : wk.y > 0 ? poseImg('jump') : poseImg(stepPose(mg.t, true)), m = M[n];
  if (!(wk.trip > 0 && Math.floor(mg.t * 10) % 2)) drawImg(x, n, 22, GROUND - wk.y - m.anchor[1] + 1, false, resSrc(n));
}

// つり：うきを まって、しずんだら タップ。casts かい
const fs = { cast: 0, st: 'wait', t: 0, wait: 2, fish: null, log: [], msg: '' };
function fishInit() { Object.assign(fs, { cast: 0, st: 'wait', t: 0, wait: fishWait(), fish: null, log: [], msg: '' }); fishHud(); }
const fishWait = () => { const [a, b] = (OUT().fish || {}).wait || [1.5, 4]; return rnd(a, b); };
function fishHud() { const F = OUT().fish || { casts: 5 }; mgHud(`${ic(CMD.coins.icon, 'xs')}${mg.coins}　${Math.min(fs.cast + 1, F.casts)}/${F.casts}かいめ`); }
function fishNext(msg) { const F = OUT().fish || { casts: 5 }; fs.msg = msg; fs.st = 'show'; fs.t = 0; const tip = $('#mgTip'); if (tip) tip.textContent = msg; }
function fishTap() {
  const F = OUT().fish || {};
  if (fs.st === 'wait') { sfx('miss'); return fishNext('はやすぎた… さかなが にげちゃった'); }
  if (fs.st === 'bite') {
    const list = F.fish || [], tot = list.reduce((s, f) => s + f.weight, 0); let r = Math.random() * tot, got = list[0]; for (const f of list) { if (r < f.weight) { got = f; break; } r -= f.weight; }
    fs.fish = got; fs.log.push(got.image); if (!mg.capped) mg.coins += got.coins; sfx('splash'); return fishNext(`${M[got.image].label.replace(/^.*：/, '')}を つった！${mg.capped ? '' : ` コイン +${got.coins}`}`);
  }
}
function fishTick(dt) {
  const F = OUT().fish || { casts: 5, bite: .8 }; fs.t += dt;
  if (fs.st === 'wait' && fs.t >= fs.wait) { fs.st = 'bite'; fs.t = 0; sfx('pop'); }
  else if (fs.st === 'bite' && fs.t >= F.bite) { fs.fish = null; fishNext('にげられた… もっと はやく タップ！'); }
  else if (fs.st === 'show' && fs.t >= 1.6) {
    fs.cast++; fs.fish = null; if (fs.cast >= F.casts) { const n = {}; fs.log.forEach(i => { n[i] = (n[i] || 0) + 1; }); return mgFinish(fs.log.length ? `つれた：${Object.entries(n).map(([i, k]) => `${M[i].label.replace(/^.*：/, '')}×${k}`).join('・')}` : 'きょうは つれなかった…', fs.log.length / 3); }
    fs.st = 'wait'; fs.t = 0; fs.wait = fishWait(); const tip = $('#mgTip'); if (tip) tip.textContent = 'うきが しずんだら すぐ タップ！';
  }
  fishHud();
}
function fishDraw(x) {
  const WY = 52; mgSky(x, WY);
  x.fillStyle = '#7FB6E0'; x.fillRect(0, WY, MGW, MGH - WY); x.fillStyle = '#9DCBEB';
  for (let i = 0; i < 10; i++) { const yy = WY + 6 + (i % 4) * 12, xx = Math.round(((i * 53 + mg.t * 8 * (i % 2 ? 1 : -1)) % MGW + MGW) % MGW); x.fillRect(xx, yy, 8, 1); }
  x.fillStyle = '#8FCB86'; x.fillRect(0, WY - 6, 58, MGH); x.fillStyle = '#6FAF6A'; x.fillRect(0, WY - 6, 58, 2); x.fillStyle = '#C9A57A'; x.fillRect(56, WY - 6, 2, MGH);
  const n = poseImg('sit'), m = M[n], cx = 10, cy = WY - 6 - m.anchor[1] + 1; drawImg(x, n, cx, cy, false, resSrc(n));
  const rodX = cx + 34, rodY = cy - 6, bx = 132, by = WY + 10 + (fs.st === 'bite' ? 3 : Math.round(Math.sin(mg.t * 3))) ;
  x.strokeStyle = '#8E5E3A'; x.fillStyle = '#8E5E3A'; for (let i = 0; i <= 12; i++) x.fillRect(Math.round(cx + 24 + i), Math.round(cy + 8 - i * 1.1), 1, 1);
  x.fillStyle = '#FFFFFF'; const sx = cx + 36, sy = Math.round(cy - 5); for (let i = 0; i <= 40; i++) { const k = i / 40; x.fillRect(Math.round(sx + (bx + 2 - sx) * k), Math.round(sy + (by - sy) * k + Math.sin(k * Math.PI) * 6), 1, 1); }
  if (fs.st !== 'show') drawImg(x, 'mg_bobber', bx, by - 3);
  if (fs.st === 'bite') { x.fillStyle = '#FFFFFF'; x.fillRect(bx - 4, by + 4, 3, 1); x.fillRect(bx + 6, by + 4, 3, 1); drawImg(x, 'bubble_surprise', cx + 14, cy - 14); }
  if (fs.st === 'show' && fs.fish) { const k = Math.min(1, fs.t / .7), fx_ = bx + (cx + 30 - bx) * k, fy = by - Math.sin(k * Math.PI) * 30 - k * 10; drawImg(x, fs.fish.image, fx_ - M[fs.fish.image].w / 2, fy - 8, true); }
}

// ---------- デバッグ（試作版だけ。せっていの「デバッグ」か URL の #debug で ひらく。スペースでは MUSE_ROOM.debug を つけない ので 出ない） ----------
const TUNE_KEY = 'muse-room/debug-tune', TUNE0 = {};
const TUNES = [
  ['affection.per_level', 'なつき 1Lvの ポイント', 5], ['rooms.unlock_level', 'となりの へやが ひらく Lv', 1], ['gauges.low', 'ゲージが あかく なる ところ', 5],
  ['coins.daily.amount', 'まいにちの おこづかい', 5], ['coins.drop.every_min', 'コインが たまる かんかく（ふん）', 5], ['coins.drop.max', '住人が もてる コイン（かい ぶん）', 1],
  ['coins.wand_catch', 'ねこじゃらし 1かいの コイン', 1], ['coins.photo.amount', 'しゃしんの コイン', 5], ['limits.treat.per_day', 'おやつ 1日の かいすう', 1],
  ['plant.pick_coins', 'はなを つんだ ときの コイン', 5], ['fun.affection_per_day', '家具あそびで なつく 1日の かいすう', 1], ['away.min', 'おかえりが でる るす（ふん）', 5],
  ['album.max', 'アルバムの まいすう', 1], ['visit.per_day', 'おきゃくさん 1日の かず', 1], ['visit.stay_min', 'おきゃくさんが いる じかん（ふん）', 1], ['visit.gift.coins', 'おみやげの コイン', 5],
];
const pathGet = (o, p) => p.split('.').reduce((x, k) => x == null ? x : Array.isArray(x) ? x.find(e => (e.id || e.image) === k) : x[k], o);
function pathSet(o, p, v) { const ks = p.split('.'), last = ks.pop(), t = pathGet(o, ks.join('.')); if (t && typeof t === 'object') t[last] = v; }
const priceTunes = () => [...CMD.commands.flatMap(c => (c.items || []).filter(i => typeof i.price === 'number').map(i => [`commands.${c.id}.items.${i.id}.price`, i.label])),
  ...((CMD.wear && CMD.wear.items) || []).map(w => [`wear.items.${w.image}.price`, (M[w.image] && M[w.image].label) || w.image])];
function loadTune() { // ちょうせいした 数は この ブラウザに のこす（もとの 数は TUNE0）
  let t = {}; try { t = JSON.parse(store.get(TUNE_KEY) || '{}'); } catch (e) { t = {}; }
  for (const [p, v] of Object.entries(t)) { const cur = pathGet(CMD, p); if (typeof cur !== 'number' || typeof v !== 'number') continue; if (!(p in TUNE0)) TUNE0[p] = cur; pathSet(CMD, p, v); }
}
function setTune(p, v) {
  const cur = pathGet(CMD, p); if (typeof cur !== 'number') return; if (!(p in TUNE0)) TUNE0[p] = cur; v = Math.max(0, Math.round(v)); pathSet(CMD, p, v);
  let t = {}; try { t = JSON.parse(store.get(TUNE_KEY) || '{}'); } catch (e) { t = {}; }
  if (v === TUNE0[p]) delete t[p]; else t[p] = v; try { store.set(TUNE_KEY, JSON.stringify(t)); } catch (e) { /* ignore */ }
  if (p === 'rooms.unlock_level' && R().affection.level >= unlockLv()) openRooms();
}
function resetTune() { for (const [p, v] of Object.entries(TUNE0)) pathSet(CMD, p, v); try { store.remove(TUNE_KEY); } catch (e) { /* ignore */ } }
const BANDS = ['あさ', 'ひる', 'ゆうがた', 'よる'];
const dbgVals = () => {
  const A = R().affection, n = R().needs, T = R().treatsToday, pots = S.furniture.filter(f => M[f.name] && M[f.name].grow);
  return [
    ['coins', 'コイン', () => W().coins, v => { W().coins = v; }, 10, 0, 99999],
    ...CMD.gauges.items.map(g => ['g.' + g.need, g.label, () => gVal(g), v => { n[g.need] = g.invert ? 100 - v : v; }, 10, 0, 100]),
    ['lv', 'なつき Lv', () => A.level, v => { const up = v > A.level; A.level = v; A.points = Math.max(A.points, (v - 1) * AFF_STEP()); if (A.points >= v * AFF_STEP()) A.points = (v - 1) * AFF_STEP(); if (up) levelUp(v); }, 1, 1, 99],
    ['pt', 'なつき ポイント', () => A.points, v => { addAff(v - A.points); }, 10, 0, 99 * AFF_STEP()],
    ['treat', 'きょう たべた おやつ', () => (T.date === dayKey() ? T.count : 0), v => { T.date = dayKey(); T.count = v; }, 1, 0, 9],
    ...(pots.length ? [['pot', 'はちうえの だんかい', () => (pots[0].grow || {}).stage || 0, v => { for (const f of pots) { f.grow = { ...(f.grow || { prog: 0 }), stage: v, last: '' }; } }, 1, 0, M[pots[0].name].grow.length - 1]] : []),
    ['speed', 'じかんの はやさ（ばい）', () => ui.fast || 1, v => { ui.fast = v; }, 1, 1, 60],
  ];
};
const dbgNum = (k, label, val, step) => `<div class="dbrow">${fitBox(esc(label), 12, 10)}<button class="dbb" data-act="dbg-step" data-k="${k}" data-d="${-step}">−</button><input class="dbi" inputmode="numeric" data-dbk="${k}" value="${val}"><button class="dbb" data-act="dbg-step" data-k="${k}" data-d="${step}">＋</button></div>`;
const dbgChips = (k, list, cur) => `<div class="row" style="gap:4px;flex-wrap:wrap">${list.map(([v, l]) => `<button class="chip t12${String(cur) === String(v) ? ' on' : ''}" data-act="dbg-set" data-k="${k}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
let dbgTab = 'state';
function openDebug() {
  const keep = ov.querySelector('.dbg') ? ov.querySelector('.dbg').scrollTop : 0, wx = wxOverride || 'auto';
  const tabs = [['state', 'じょうたい'], ['world', 'せかい'], ['event', 'できごと'], ['tune', 'ちょうせい']];
  let body = '';
  if (dbgTab === 'state') body = dbgVals().map(([k, l, g, , st]) => dbgNum(k, l, g(), st)).join('');
  else if (dbgTab === 'world') body = `<div class="t12 sub">てんき</div>${dbgChips('wx', [['auto', 'じどう'], ...(SEA ? SEA.weather.map(w => [w.id, w.label || w.id]) : [])], wx)}
    <div class="t12 sub">じかんたい</div>${dbgChips('band', [['auto', 'じどう'], ...BANDS.map(b => [b, b])], bandOverride || 'auto')}
    <div class="t12 sub">つき（きせつの かざり・てんきの でやすさ）</div>${dbgChips('month', [['auto', 'じどう'], ...Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + 'がつ'])], monthOverride || 'auto')}
    <div class="t12 sub">いる ばしょ</div>${dbgChips('room', S.rooms.map((r, i) => [i, roomName(i)]), S.here)}`;
  else if (dbgTab === 'event') body = [['open-room', 'となりの へやを ひらく'], ['guest', 'おきゃくさんを よぶ'], ['drop', 'コインを もたせる（3かい ぶん）'], ['newday', 'つぎの 日に する（おこづかい・おやつ・おきゃくさん）'], ['muse', 'Muse の かわりに たのみに こたえる'], ['away30', 'るす 30ぷんで ひらきなおす'], ['away480', 'るす 8じかんで ひらきなおす'], ['wake', 'おこす'], ['sleep', 'ねかせる'], ['reset', S.dbgReset && now() - S.dbgReset < 5000 ? 'もう いちど おすと ぜんぶ けす' : 'データを ぜんぶ けす']]
    .map(([k, l]) => `<button class="win btn${k === 'reset' ? ' hot' : ''}" data-act="dbg-do" data-k="${k}" style="min-height:40px"><span class="t12">${esc(l)}</span></button>`).join('');
  else body = `<div class="t12 sub">data/commands.json の 数を この ブラウザだけで かえる（ほぞんの データとは べつ）</div>${TUNES.map(([p, l, st]) => dbgNum('t:' + p, l, pathGet(CMD, p), st)).join('')}
    <div class="t12 sub">ねだん</div>${priceTunes().map(([p, l]) => dbgNum('t:' + p, l, pathGet(CMD, p), 5)).join('')}
    <button class="win btn" data-act="dbg-do" data-k="untune"><span class="t12">ぜんぶ もとの 数に もどす</span></button>`;
  openOv(`<div class="win dbg scroll" style="display:flex;flex-direction:column;gap:6px;max-height:100%;overflow:auto">
    <div class="row" style="justify-content:space-between"><span class="t16 nw">デバッグ</span><span class="t12 sub nw">しさくばん だけ</span></div>
    <div class="row" style="gap:4px">${tabs.map(([k, l]) => `<button class="chip nw${dbgTab === k ? ' on' : ''}" data-act="dbg-tab" data-k="${k}" style="flex:1;min-width:0;padding:4px 2px;font-size:11px">${l}</button>`).join('')}</div>
    <div style="display:flex;flex-direction:column;gap:6px">${body}</div>
    <button class="win btn" data-act="dbg-close"><span class="row t16">${ic('icon_close', 's')}とじる</span></button></div>`);
  ov.querySelector('.dbg').scrollTop = keep; fitAll(ov);
}
function dbgApply(k, v) {
  if (k.startsWith('t:')) setTune(k.slice(2), v);
  else { const d = dbgVals().find(x => x[0] === k); if (!d) return; d[3](clamp(Math.round(v), d[5], d[6])); }
  save(); renderTop(); renderPanel(); openDebug();
}
function dbgDo(k) {
  if (k === 'open-room') { if (!openRooms()) toast('もう ひらいているよ'); else toast('となりの へやを ひらいた'); }
  else if (k === 'muse') { const q = readInbox()[0]; if (!q) toast('まだの たのみは ないよ'); else if (q.type === 'update') finishRequest(q.id, { ok: false, reason: 'しさくばんは つくりなおせない' }); else { const smp = ((SAMPLES && SAMPLES.samples) || []).find(r => !S.custom.some(c => c.name === r.name)), got = smp ? receiveFurniture(smp) : { ok: false, reason: 'しさくばんの サンプルが もう ない' }; finishRequest(q.id, got.ok ? { ok: true, name: got.name } : { ok: false, reason: got.reason }); } closeOv(); return; }
  else if (k === 'guest') { S.visitsToday = { date: dayKey(), ids: [] }; closeOv(); return takeCard(sampleCard()); }
  else if (k === 'drop') { W().lastDrop = now() - CMD.coins.drop.every_min * 60000 * 3; gatherCoins(); }
  else if (k === 'newday') { W().dailyDate = ''; W().photoDate = ''; R().treatsToday = { date: dayKey(), count: 0 }; S.visitsToday = { date: dayKey(), ids: [] }; if (S.diary[dayKey()]) delete S.diary[dayKey()].funN; S.furniture.forEach(f => { if (f.grow) f.grow.last = ''; }); dailyBonus(); }
  else if (k === 'away30' || k === 'away480') { const d = JSON.parse(JSON.stringify(S)); d.savedAt = now() - (k === 'away30' ? 31 : 480) * 60000; return __proto.putSave(d); }
  else if (k === 'wake') { R().sleeping = false; res.pose = 'idle'; R().needs.sleepy = Math.min(R().needs.sleepy, 20); }
  else if (k === 'sleep') { R().needs.sleepy = 95; }
  else if (k === 'reset') { if (S.dbgReset && now() - S.dbgReset < 5000) { resetTune(); return __proto.reset(); } S.dbgReset = now(); }
  else if (k === 'untune') resetTune();
  save(); renderTop(); renderPanel(); openDebug();
}
function dbgSet(k, v) {
  if (k === 'wx') __proto.setWeather(v === 'auto' ? null : v);
  else if (k === 'band') { bandOverride = v === 'auto' ? null : v; for (const c in srcCache) delete srcCache[c]; }
  else if (k === 'month') __proto.setMonth(v === 'auto' ? null : +v);
  else if (k === 'room') { const i = +v; if (i !== S.here) { if (!['view', 'menu'].includes(ui.mode)) endMode(); ui.mode = 'view'; goRoom(i, true); } }
  renderTop(); openDebug();
}
function closeDebug() { closeOv(); render(); }
ov.addEventListener('change', e => { const i = e.target.closest('[data-dbk]'); if (i) { const v = parseFloat(i.value); if (!isNaN(v)) dbgApply(i.dataset.dbk, v); } });

// ---------- loop ----------
let last = 0, clock = 0, saveT = 0, topT = 0;
// へやの まわり（#roomBox の 背景）：時間帯と 天気の 空の いろ。あめ・ゆきは つぶを ふらせる（CSS の wx-rain・wx-snow）
let bgKey = '';
// へやの うしろの けしき：じかんたいの bg_scene_<asa|hiru|yugata|yoru>（ゆきの ふる 日と 12〜2月は _snow）を よこに ならべ、空は manifest の sky の グラデーション。
// けしきの 下の はしを 部屋の 絵の y＝170 ドットに あわせ、部屋と おなじ 大きさ（1ドット＝scale px）で 出す。くもり・雨・ゆきは すこし くらく
const BG_KEY = { あさ: 'asa', ひる: 'hiru', ゆうがた: 'yugata', よる: 'yoru' };
const SCENE_Y = 84; // けしきの 下の はし（部屋の 絵の y ドット）。かべの 上の すみに 山と おかが 見える 高さ。その 下は けしきの いちばん下の いろで ぬる
const groundMemo = {};
function groundOf(n) { if (groundMemo[n]) return groundMemo[n]; const el = IM[n] && IM[n].el; if (!el) return '#7DB45A'; const c = document.createElement('canvas'); c.width = el.naturalWidth; c.height = el.naturalHeight; const x = c.getContext('2d'); x.drawImage(el, 0, 0); const d = x.getImageData(1, c.height - 1, 1, 1).data; return (groundMemo[n] = `rgb(${d[0]},${d[1]},${d[2]})`); }
const sceneEl = document.createElement('div'); sceneEl.id = 'scene'; box.prepend(sceneEl);
// いまの けしき（skyBg と 窓の ガラスで おなじ ものを つかう）
function sceneNow() {
  const b = band(), wx = weather(), night = b === 'よる', c = wx && wx.sky ? wx.sky[night ? 'night' : 'day'] : b === 'ひる' ? SKYC : SKY[b];
  const snow = (wx && wx.fall === 'snow') || [12, 1, 2].includes(monthNow()), sn = `bg_scene_${BG_KEY[b] || 'hiru'}${snow ? '_snow' : ''}`, sm = M[sn];
  const w = box.clientWidth, H = box.clientHeight, h = Math.max(60, H - RBAR_H), ty = (h - 216 * scale) / 2, ok = !!(sm && IM[sn] && IM[sn].src), dim = !!(wx && wx.sky);
  return { b, wx, night, c, sn, sm, w, H, h, ty, ok, dim, sky: dim ? [c[0], c[2]] : (sm && sm.sky) || [c[0], c[2]], key: c.join() + (wx && wx.fall || '') + sn + scale + h + 'H' + H };
}
function skyBg() {
  const Q = sceneNow(), { wx, night, c, sn, sm, w, h, ty } = Q;
  if (Q.key === bgKey) return; bgKey = Q.key;
  box.style.backgroundColor = c[2]; box.style.backgroundImage = `repeating-conic-gradient(${c[1]}55 0 25%,transparent 0 50%)`; box.style.backgroundSize = '12px 12px';
  if (Q.ok) {
    const dim = Q.dim;
    box.style.backgroundImage = `linear-gradient(${Q.sky[0]}, ${Q.sky[1]})`; box.style.backgroundSize = '';
    const by = ty + SCENE_Y * scale, gc = groundOf(sn);
    Object.assign(sceneEl.style, { backgroundImage: `url(${IM[sn].src}), linear-gradient(transparent ${by - 1}px, ${gc} ${by - 1}px)`, backgroundSize: `${sm.w * scale}px ${sm.h * scale}px, 100% 100%`, backgroundRepeat: 'repeat-x, no-repeat', backgroundPosition: `${(w - sm.w * scale) / 2}px ${by - sm.h * scale}px, 0 0`, filter: dim ? 'brightness(.82) saturate(.65)' : '' });
  } else sceneEl.style.backgroundImage = '';
  box.classList.toggle('wx-rain', !!wx && wx.fall === 'rain'); box.classList.toggle('wx-snow', !!wx && wx.fall === 'snow'); box.classList.toggle('wx-night', night);
}
// 窓の ガラス（「6-1」）：ガラスの ドットに、その ばしょの うしろに 見える けしき（けしき・空の グラデーション・地面）を そのまま 描く。
// 窓の 外と 部屋の うしろの けしきが いつも つながる。GLINT の ドット（ガラスの ひかり）は けしきに 白を 45% かさねる。あめ・ゆきの つぶは そのまま
const GLINT = '#EAF6FC', glassCache = new Map();
const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function dimRGB([r, g, b]) { r *= .82; g *= .82; b *= .82; const s = .65; return [(.213 + .787 * s) * r + (.715 - .715 * s) * g + (.072 - .072 * s) * b, (.213 - .213 * s) * r + (.715 + .285 * s) * g + (.072 - .072 * s) * b, (.213 - .213 * s) * r + (.715 - .715 * s) * g + (.072 + .928 * s) * b].map(v => clamp(Math.round(v), 0, 255)); }
function sceneAt(Q, X, Y) { // 部屋の 絵の ドット (X, Y) の うしろに 見える いろ
  const { sm, sn } = Q, sy = Math.floor(Y) - SCENE_Y + sm.h;
  if (sy >= sm.h) { const g = groundOf(sn).match(/\d+/g).map(Number); return Q.dim ? dimRGB(g) : g; }
  if (sy >= 0) { const d = dotsOf(sn), sx = ((Math.floor(X + (sm.w - 258) / 2) % sm.w) + sm.w) % sm.w, o = (sy * sm.w + sx) * 4; if (d && d[o + 3] > 128) { const g = [d[o], d[o + 1], d[o + 2]]; return Q.dim ? dimRGB(g) : g; } }
  const t = clamp((Q.ty + (Y + .5) * scale) / Math.max(1, Q.H), 0, 1), A = hexRGB(Q.sky[0]), B = hexRGB(Q.sky[1]);
  return A.map((v, i) => Math.round(v + (B[i] - v) * t));
}
function glassSrc(n, f, b) {
  const I = IM[n], m = M[n]; if (!m.window || !I || !I.el || isYard()) return null;
  const Q = sceneNow(); if (!Q.ok || !dotsOf(Q.sn)) return null;
  const gm = glassOf(n), lm = glintOf(n); if (!gm) return null;
  const wx = Q.wx, tp = m.tint ? curTint() : null, fall = wx && wx.fall ? { kind: wx.fall, fr: Math.floor(clock * 4) % 4 } : null, d = placeImg(n, f, { foot: footOf(f) }), fl = f.dir === 'left';
  const k = [n, d.x, d.y, fl, Q.key, tp ? tp.key : '', fall ? fall.kind + fall.fr : ''].join('|');
  if (glassCache.has(k)) return glassCache.get(k);
  if (glassCache.size > 60) glassCache.clear();
  const skyV = new Set(SKYC.map(h => parseInt(h.slice(1), 16)));
  const src = recolor(I.el, tp ? tintMap(n, tp) : {}, fall, x => {
    const W = x.canvas.width, sx = W / m.w, sy = x.canvas.height / m.h, id = x.getImageData(0, 0, W, x.canvas.height), D = id.data;
    for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) {
      const o = j * m.w + i; if (!gm[o] && !(lm && lm[o])) continue;
      const p0 = (Math.floor(j * sy) * W + Math.floor(i * sx)) * 4, v = (D[p0] << 16) | (D[p0 + 1] << 8) | D[p0 + 2];
      if (gm[o] && !skyV.has(v)) continue; // あめ・ゆきの つぶ
      let c = sceneAt(Q, d.x + (fl ? m.w - 1 - i : i) + .5, d.y + j + .5);
      if (!gm[o]) c = c.map(v => Math.round(v + (255 - v) * .45));
      for (let yy = Math.floor(j * sy); yy < Math.floor((j + 1) * sy); yy++) for (let xx = Math.floor(i * sx); xx < Math.floor((i + 1) * sx); xx++) { const p = (yy * W + xx) * 4; D[p] = c[0]; D[p + 1] = c[1]; D[p + 2] = c[2]; D[p + 3] = 255; }
    }
    x.putImageData(id, 0, 0);
  });
  glassCache.set(k, src); return src;
}
function frame(t) {
  const dt = Math.min(.1, (t - (last || t)) / 1000); last = t; clock += dt;
  if (ui.mode !== 'setup') {
    decay(dt / 60 * (ui.fast || 1));
    if (ui.mode === 'wand') { if (res.hop) hopTick(dt); tickWand(dt); if (res.bubbleT > 0 && (res.bubbleT -= dt) <= 0) res.bubble = null; }
    else if (ui.mode === 'yarn') tickYarn(dt);
    else tickRes(dt);
    if (gst) tickGuest(dt);
    fxs = fxs.filter(f => (f.t -= dt) > 0);
    S.treats = S.treats.filter(t => t.until > now());
    if ((saveT += dt) > 5) { saveT = 0; save(); }
    if ((topT += dt) > 1) { topT = 0; if (ui.mode === 'view' || ui.mode === 'menu') { gatherCoins(); dailyBonus(); } if (ui.mode !== 'setup') renderTop(); if (ui.mode === 'view' || ui.mode === 'menu') { renderTop(); if (ui.mode === 'view') panel.querySelectorAll('.win')[1].outerHTML = hud(); } }
  }
  paint(); if (ed.sel) placePop(); roomBtn(); audioTick(); skyBg();
  requestAnimationFrame(frame);
}
function start() {
  res.a = R().a ?? 3.5; res.b = R().b ?? 3.5; document.title = spaceName();
  render(); fit(); say(idleMsg());
  if (!S.setupDone) showSetup();
  else if (awayInfo.min >= ((CMD.away && CMD.away.min) || 30)) openAway();
  else if (awayInfo.min >= LIFE().greet.min && forced('greet') !== false && !outNow()) greet();
  if (DEBUG && /debug/.test(location.hash) && S.setupDone) setTimeout(openDebug, 300);
  const hv = location.hash.match(/visit=([\w-]+)/); if (hv && S.setupDone) { history.replaceState(null, '', location.pathname + location.search); setTimeout(() => askLinkCard(hv[1]), 800); }
  requestAnimationFrame(() => { window.__ready = true; frame(performance.now()); }); // テストは __ready を まつ（1まいめを 描いた あと）
  document.addEventListener('visibilitychange', () => { R().a = res.a; R().b = res.b; save(); });
  window.checkPoses = checkPoses; // Muse が ポーズの 実測を 見る API（「1-4」）
  window.readInbox = readInbox; window.finishRequest = finishRequest; // Muse（エージェント）が 伝言板を 読む・けっかを 書く API（「8-2」）
  window.receiveFurniture = raw => { const r = receiveFurniture(raw); if (ui.mode === 'edit') renderCatalog(); return r; }; // Muse が レシピを とどける API
  window.__proto = { reqAdd, readInbox, finishRequest, cleanInbox, inboxTick, setUpdRebuild: v => { updRebuild = v; }, setBand: v => { bandOverride = v; for (const c in srcCache) delete srcCache[c]; }, S: () => S, render, think, followPlan, followChance, gait, routine, sniffNew, greet, seasonSpot, lightsOut, lightsBack, curRoom, favName, lookAt, dream, birdCome, bird: () => bird, seedSeen, newer, verText, editRevert: () => exitEdit(false), callReset: () => { callLog = []; }, shownCmds, isYard, placeOk, roomItems, roomName, openDebug, setTune, resetTune, band, sliding: () => sliding, pathGet, CMD: () => CMD, ui, res, wd, tr, ed, yr, P, scale: () => scale, hitF: (x, y) => { const [X, Y] = toDots({ clientX: x, clientY: y }), h = hitTest(X, Y, 'f'); return h ? h.ref.name : null; }, save, renderTop, liftSel, blockedSet, poseImg, checkPoses, poseRange, resetPoseCheck: () => { poseMemo = null; }, stepPose, gatherCoins, holdCoins, takeCoins, wandOff, passClosed, lampGlow, lightLayers, sunGlass, glassOf, glintOf, glassSrc, sceneNow, sceneAt, litOf, dotsOf, surfAt, wallZ, lampsOn, receiveFurniture, starterRoom, themeFor, setupRoom, curTint, srcOf, clockHands, clockAngles, setClock: d => { clockOverride = d; }, weather, topIcon, sunlight, setWeather: id => { wxOverride = id; wxMemo.k = null; for (const k in srcCache) delete srcCache[k]; }, setMonth: m => { monthOverride = m; wxMemo.k = null; }, decoNow, addAff, dlog, diaryLine, openDiary, openAway, awayInfo: () => awayInfo, goRoom, openRooms, here, funOf, doFun, furnTap, water: f => furnTap(f), takeCard, makeCard, sampleCard, askLinkCard, friendBlock, friendUnblock, isBlocked, inEvery, parseCard, goalDone, renderGoals, perfEff, mgCapped, offShort, thumbSize, openStatus, openAlbum, delAlbum, toast, gst: () => gst, endVisit, addFriend, openFriends, friendCall, playGuest, startErrand, errandBack, outNow, mg, wk, fs, mgOpen, mgTap, mgQuit, walkJump, catalogItems, renderDress, dr, skyBg, openOrder, openSettings, enterDress, buyWear, putWear, album: albumList, compose, cam, snapshot, sfxLog: () => sfxLog, levelUp, THEMES: () => THEMES, SAMPLES: () => SAMPLES, M: () => M, fits, reset: () => { saveOff = true; localStorage.clear(); location.reload(); }, putSave: d => { saveOff = true; store.set(`muse-room/${d.roomId}/v1`, JSON.stringify(d)); location.reload(); } };
}
boot().catch(e => { if (!(e instanceof LoadErr)) console.error(e); loadFailed(e instanceof LoadErr ? e.message : "よみこみの とちゅうで とまったよ", e instanceof LoadErr && e.retry ? "もういちど よみこむ" : "ページを よみなおす", false, e instanceof LoadErr ? e.lines : [String(e && (e.name + ': ' + e.message)).slice(0, 200)], e instanceof LoadErr ? e.files : []); });
}
