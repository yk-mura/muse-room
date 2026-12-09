// Tiny pixel-art rasterizer: draw shapes on a low-res grid, outline them, export PNG / SVG.
const zlib = require('zlib');

const OL = '#3A2820';
const hx = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const sh = (h, f) => '#' + hx(h).map(v => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');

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
  ell(cx, cy, rx, ry, fc, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot), R = Math.max(rx, ry);
    return this.area(cx - R, cy - R, cx + R, cy + R, (x, y) => {
      const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = -dx * s + dy * c;
      return u * u / (rx * rx) + v * v / (ry * ry) <= 1;
    }, fc);
  }
  rect(x, y, w, h, fc) { return this.area(x, y, x + w - 1, y + h - 1, (px, py) => px >= x && px < x + w && py >= y && py < y + h, fc); }
  line(x0, y0, x1, y1, c, t = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (let n = 0; n < 2000; n++) {
      for (let i = 0; i < t; i++) for (let j = 0; j < t; j++) this.set(x0 + i, y0 + j, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return this;
  }
  bitmap(rows, x0, y0, c) { rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') this.set(x0 + x, y0 + y, c); })); return this; }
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
  svg(s = 2, names) {
    names = names || {};
    const by = {};
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const c = this.p[y * this.w + x]; if (!c) { x++; continue; }
        let e = x; while (e < this.w && this.p[y * this.w + e] === c) e++;
        (by[c] ||= []).push(`M${x * s} ${y * s}h${(e - x) * s}v${s}h${-(e - x) * s}z`); x = e;
      }
    }
    return `<svg width="${this.w * s}" height="${this.h * s}" viewBox="0 0 ${this.w * s} ${this.h * s}" fill="none" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">\n` +
      Object.entries(by).map(([c, d]) => `<path ${names[c] ? `id="${names[c]}" ` : ''}fill="${c}" d="${d.join('')}"/>`).join('\n') + '\n</svg>\n';
  }
  png(s = 2) {
    const W = this.w * s, H = this.h * s, raw = Buffer.alloc((W * 4 + 1) * H);
    for (let y = 0; y < H; y++) {
      raw[y * (W * 4 + 1)] = 0;
      for (let x = 0; x < W; x++) {
        const c = this.p[Math.floor(y / s) * this.w + Math.floor(x / s)], o = y * (W * 4 + 1) + 1 + x * 4;
        if (c) { const [r, g, b] = hx(c); raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255; }
      }
    }
    const chunk = (type, data) => {
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type), data]);
      const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
      return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  }
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// Isometric kit: footprint w (a-axis, down-right) x d (b-axis, down-left), height H in dots.
// 1 tile = 32 x 16 dots. The footprint's top corner sits at (d*16+1, H+1) on the canvas.
function iso(w, d, H, pad = 0) {
  const ox = d * 16 + 1, oy = H + 1;
  const cv = new Cv((w + d) * 16 + 2, H + (w + d) * 8 + 2 + pad);
  const P = (a, b, z = 0) => [ox + (a - b) * 16, oy + (a + b) * 8 - z];
  const pb = (b, a0, a1, z0, z1) => [P(a0, b, z0), P(a1, b, z0), P(a1, b, z1), P(a0, b, z1)];
  const pa = (a, b0, b1, z0, z1) => [P(a, b0, z0), P(a, b1, z0), P(a, b1, z1), P(a, b0, z1)];
  const box = (a, b, z, aw, bd, h, c, o = {}) => cv.lay(t => {
    const a1 = a + aw, b1 = b + bd, z1 = z + h;
    t.poly([P(a1, b, z), P(a1, b1, z), P(a1, b1, z1), P(a1, b, z1)], o.r || sh(c, .72));
    t.poly([P(a, b1, z), P(a1, b1, z), P(a1, b1, z1), P(a, b1, z1)], o.l || sh(c, .86));
    t.poly([P(a, b, z1), P(a1, b, z1), P(a1, b1, z1), P(a, b1, z1)], o.t || c);
    if (!o.nohl && h >= 2) {
      const hl = sh(o.t || c, 1.12), p1 = P(a, b1, z1), p2 = P(a1, b1, z1), p3 = P(a1, b, z1);
      t.line(p1[0] + 1, p1[1] - 1, p2[0], p2[1] - 1, hl); t.line(p3[0] - 1, p3[1] - 1, p2[0], p2[1] - 1, hl);
    }
  }, o.oc === undefined ? OL : o.oc);
  const cyl = (a, b, z, r, h, c, side) => cv.lay(t => {
    const [x, y] = P(a, b, z), rx = r * 22.6, ry = r * 11.3;
    t.ell(x, y, rx, ry, side || sh(c, .8)); t.rect(x - rx, y - h, 2 * rx, h, side || sh(c, .8)); t.ell(x, y - h, rx, ry, c);
  });
  const elli = (a, b, z, r, c, oc = OL) => cv.lay(t => { const [x, y] = P(a, b, z); t.ell(x, y, r * 22.6, r * 11.3, c); }, oc);
  return { cv, P, pb, pa, box, cyl, elli, ox, oy };
}

module.exports = { Cv, iso, sh, OL };
