// Máscaras pintáveis (terreno, caverna, água): 1 byte por pixel, MASK_RES pixels por célula.
import { chaikin, simplify, ringArea } from "./geom.js";

export const MASK_RES = 16;
const TILE = 32;

export class Mask {
  constructor(w, h, data = null) {
    this.w = w; this.h = h;
    this.data = data || new Uint8Array(w * h);
    this.version = 0;
    this.cv = 0; // versão "confirmada" (geometria de caverna/água só recalcula nela)
    this._stroke = null;
    this._live = false;
  }
  bump() { this.version++; if (!this._live) this.cv = this.version; }
  static forMap(cellsW, cellsH) { return new Mask(cellsW * MASK_RES, cellsH * MASK_RES); }
  clone() { const m = new Mask(this.w, this.h, new Uint8Array(this.data)); return m; }
  get(x, y) {
    x = x < 0 ? 0 : x >= this.w ? this.w - 1 : x | 0;
    y = y < 0 ? 0 : y >= this.h ? this.h - 1 : y | 0;
    return this.data[y * this.w + x];
  }
  // valor bilinear (0..255) em coordenadas de pixel da máscara
  sample(fx, fy) {
    const x = fx - 0.5, y = fy - 0.5;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = x - x0, ty = y - y0;
    const a = this.get(x0, y0), b = this.get(x0 + 1, y0), c = this.get(x0, y0 + 1), d = this.get(x0 + 1, y0 + 1);
    return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  }
  sampleCell(cx, cy) { return this.sample(cx * MASK_RES, cy * MASK_RES); }
  isEmpty() {
    if (this._emptyV === this.version) return this._empty;
    let e = true;
    const d = this.data;
    for (let i = 0; i < d.length; i++) if (d[i]) { e = false; break; }
    this._emptyV = this.version; this._empty = e;
    return e;
  }
  fill(v) { this.beginTouch(0, 0, this.w, this.h); this.data.fill(v); this.bump(); }
  bbox(th = 1) {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    const { w, h, data } = this;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (data[row + x] >= th) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  }

  // ---- Pincel ----
  // cx, cy, r em pixels da máscara. mode: add | sub | max | min | set
  paint(cx, cy, r, { strength = 1, hardness = 0.6, mode = "add", value = 255 } = {}) {
    const x0 = Math.max(0, Math.floor(cx - r - 1)), y0 = Math.max(0, Math.floor(cy - r - 1));
    const x1 = Math.min(this.w, Math.ceil(cx + r + 1)), y1 = Math.min(this.h, Math.ceil(cy + r + 1));
    if (x1 <= x0 || y1 <= y0) return null;
    this.beginTouch(x0, y0, x1, y1);
    const inner = r * hardness, span = Math.max(0.75, r - inner);
    const d = this.data, w = this.w;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (dist > r + 0.5) continue;
        let f = dist <= inner ? 1 : 1 - (dist - inner) / span;
        if (f <= 0) continue;
        f = f * f * (3 - 2 * f) * strength;
        const i = y * w + x, v = d[i];
        let nv = v;
        if (mode === "add") nv = v + (255 - v) * f;
        else if (mode === "sub") nv = v - v * f;
        else if (mode === "max") nv = Math.max(v, 255 * f);
        else if (mode === "min") nv = Math.min(v, 255 * (1 - f));
        else if (mode === "set") nv = v + (value - v) * f;
        d[i] = nv < 0 ? 0 : nv > 255 ? 255 : Math.round(nv);
      }
    }
    this.bump();
    return { x0, y0, x1, y1 };
  }
  // Preenche polígono (em pixels da máscara) com valor; usado pela IA e pelos geradores
  fillPolygon(ring, value = 255, mode = "max") {
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const p of ring) { bx0 = Math.min(bx0, p[0]); by0 = Math.min(by0, p[1]); bx1 = Math.max(bx1, p[0]); by1 = Math.max(by1, p[1]); }
    const x0 = Math.max(0, Math.floor(bx0)), y0 = Math.max(0, Math.floor(by0));
    const x1 = Math.min(this.w, Math.ceil(bx1)), y1 = Math.min(this.h, Math.ceil(by1));
    if (x1 <= x0 || y1 <= y0) return null;
    this.beginTouch(x0, y0, x1, y1);
    const n = ring.length;
    for (let y = y0; y < y1; y++) {
      const py = y + 0.5;
      const xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a[1] > py) !== (b[1] > py)) xs.push(a[0] + ((py - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const sx = Math.max(x0, Math.ceil(xs[k] - 0.5)), ex = Math.min(x1, Math.floor(xs[k + 1] - 0.5) + 1);
        for (let x = sx; x < ex; x++) {
          const i = y * this.w + x;
          this.data[i] = mode === "max" ? Math.max(this.data[i], value) : mode === "min" ? Math.min(this.data[i], value) : value;
        }
      }
    }
    this.bump();
    return { x0, y0, x1, y1 };
  }
  blurRect(rect, passes = 1) {
    const { w, h } = this;
    const x0 = Math.max(0, rect.x0 - 2), y0 = Math.max(0, rect.y0 - 2), x1 = Math.min(w, rect.x1 + 2), y1 = Math.min(h, rect.y1 + 2);
    this.beginTouch(x0, y0, x1, y1);
    for (let p = 0; p < passes; p++) {
      const src = new Uint8Array(this.data);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        let s = 0, c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          s += src[yy * w + xx]; c++;
        }
        this.data[y * w + x] = Math.round(s / c);
      }
    }
    this.bump();
  }

  // ---- Desfazer por blocos (copia só o que foi tocado) ----
  beginStroke() { this._stroke = new Map(); this._live = true; }
  beginTouch(x0, y0, x1, y1) {
    if (!this._stroke) return;
    const tx0 = Math.floor(x0 / TILE), ty0 = Math.floor(y0 / TILE);
    const tx1 = Math.floor((x1 - 1) / TILE), ty1 = Math.floor((y1 - 1) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const key = ty * 65536 + tx;
      if (!this._stroke.has(key)) this._stroke.set(key, this._copyTile(tx, ty));
    }
  }
  _copyTile(tx, ty) {
    const x0 = tx * TILE, y0 = ty * TILE;
    const w = Math.min(TILE, this.w - x0), h = Math.min(TILE, this.h - y0);
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) out.set(this.data.subarray((y0 + y) * this.w + x0, (y0 + y) * this.w + x0 + w), y * w);
    return { tx, ty, w, h, data: out };
  }
  _writeTile(t) {
    const x0 = t.tx * TILE, y0 = t.ty * TILE;
    for (let y = 0; y < t.h; y++) this.data.set(t.data.subarray(y * t.w, (y + 1) * t.w), (y0 + y) * this.w + x0);
  }
  endStroke() {
    const before = this._stroke;
    this._stroke = null;
    this._live = false;
    this.cv = this.version;
    if (!before || !before.size) return null;
    const after = [];
    let rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const t of before.values()) {
      after.push(this._copyTile(t.tx, t.ty));
      rect = { x0: Math.min(rect.x0, t.tx * TILE), y0: Math.min(rect.y0, t.ty * TILE), x1: Math.max(rect.x1, t.tx * TILE + t.w), y1: Math.max(rect.y1, t.ty * TILE + t.h) };
    }
    const beforeArr = [...before.values()];
    const self = this;
    return {
      rectCells: { x0: rect.x0 / MASK_RES, y0: rect.y0 / MASK_RES, x1: rect.x1 / MASK_RES, y1: rect.y1 / MASK_RES },
      undo() { for (const t of beforeArr) self._writeTile(t); self.version++; self.cv = self.version; },
      redo() { for (const t of after) self._writeTile(t); self.version++; self.cv = self.version; },
    };
  }
}

// ---- Contornos (marching squares) → anéis em células ----
export function traceContours(mask, { threshold = 127.5, pad = 12, smooth = 1, tol = 0.015, minArea = 0.04, jitter = null } = {}) {
  const W = mask.w + pad * 2, H = mask.h + pad * 2;
  const v = (i, j) => (i <= 0 || j <= 0 || i >= W - 1 || j >= H - 1 ? 0 : mask.get(i - pad, j - pad));
  const t = threshold;
  const pts = new Map();
  const adj = new Map();
  const ptKey = (i, j, vert) => ((j * (W + 1) + i) * 2 + (vert ? 1 : 0));
  const edgePoint = (i, j, vert) => {
    const k = ptKey(i, j, vert);
    if (!pts.has(k)) {
      let x, y;
      if (!vert) { const a = v(i, j), b = v(i + 1, j); const f = (t - a) / (b - a || 1e-9); x = i + Math.max(0, Math.min(1, f)); y = j; }
      else { const a = v(i, j), b = v(i, j + 1); const f = (t - a) / (b - a || 1e-9); x = i; y = j + Math.max(0, Math.min(1, f)); }
      pts.set(k, [x + 0.5 - pad, y + 0.5 - pad]);
    }
    return k;
  };
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b); adj.get(b).push(a);
  };
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const tl = v(i, j) > t, tr = v(i + 1, j) > t, br = v(i + 1, j + 1) > t, bl = v(i, j + 1) > t;
      const c = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (c === 0 || c === 15) continue;
      const T = () => edgePoint(i, j, false), B = () => edgePoint(i, j + 1, false);
      const L = () => edgePoint(i, j, true), R = () => edgePoint(i + 1, j, true);
      switch (c) {
        case 1: case 14: link(L(), B()); break;
        case 2: case 13: link(B(), R()); break;
        case 3: case 12: link(L(), R()); break;
        case 4: case 11: link(T(), R()); break;
        case 6: case 9: link(T(), B()); break;
        case 7: case 8: link(T(), L()); break;
        case 5: case 10: {
          const center = (v(i, j) + v(i + 1, j) + v(i + 1, j + 1) + v(i, j + 1)) / 4 > t;
          if ((c === 5) === center) { link(T(), L()); link(B(), R()); } else { link(T(), R()); link(L(), B()); }
          break;
        }
      }
    }
  }
  const visited = new Set();
  const rings = [];
  for (const start of adj.keys()) {
    if (visited.has(start)) continue;
    const ring = [];
    let prev = -1, cur = start;
    let guard = 0;
    while (guard++ < 5e6) {
      visited.add(cur);
      ring.push(pts.get(cur));
      const nb = adj.get(cur);
      let nxt = nb[0] !== prev ? nb[0] : nb[1];
      if (nb.length > 2) nxt = nb.find((n) => n !== prev && !visited.has(n)) ?? nb[0];
      if (nxt === undefined || nxt === start) break;
      if (visited.has(nxt)) break;
      prev = cur; cur = nxt;
    }
    if (ring.length < 4) continue;
    let r = ring.map((p) => [p[0] / MASK_RES, p[1] / MASK_RES]);
    r = simplify(r, tol, true);
    if (smooth) r = chaikin(r, smooth, true);
    if (Math.abs(ringArea(r)) < minArea) continue;
    if (jitter) r = jitter(r);
    rings.push(r);
  }
  return rings;
}

// ---- Serialização (deflate + base64) ----
async function streamBytes(bytes, Stream) {
  const cs = new Stream("deflate");
  const w = cs.writable.getWriter();
  w.write(bytes); w.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}
function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export async function encodeMask(mask) {
  if (mask.isEmpty()) return { w: mask.w, h: mask.h, empty: true };
  const z = await streamBytes(mask.data, CompressionStream);
  return { w: mask.w, h: mask.h, z: toB64(z) };
}
export async function decodeMask(obj) {
  const m = new Mask(obj.w, obj.h);
  if (obj.empty || !obj.z) return m;
  const raw = await streamBytes(fromB64(obj.z), DecompressionStream);
  m.data.set(raw.subarray(0, m.data.length));
  return m;
}
