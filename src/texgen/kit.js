// Ferramentas de geração de texturas: buffers RGB+altura, cores, relevo com luz e tiles sem emenda.
import { makePerlin, makeWorley, smoothstep, clamp01 } from "../core/noise.js";
import { mulberry32, hash2 } from "../core/rng.js";

export { makePerlin, makeWorley, smoothstep, clamp01, mulberry32, hash2 };

export function hex(c) {
  const s = c.replace("#", "");
  const n = parseInt(s.length === 3 ? s.split("").map((x) => x + x).join("") : s, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// Buffer de textura: W x H pixels, canais r,g,b (0..1) e h (altura 0..1)
export class Tex {
  constructor(w, h) {
    this.w = w; this.h = h;
    const n = w * h;
    this.r = new Float32Array(n); this.g = new Float32Array(n); this.b = new Float32Array(n);
    this.ht = new Float32Array(n);
    this.ao = new Float32Array(n).fill(1);
  }
  set(i, c, k = 1) { this.r[i] = c[0] * k; this.g[i] = c[1] * k; this.b[i] = c[2] * k; }
  // mistura cor c com alpha a no pixel i
  blend(i, c, a) {
    this.r[i] += (c[0] - this.r[i]) * a; this.g[i] += (c[1] - this.g[i]) * a; this.b[i] += (c[2] - this.b[i]) * a;
  }
  mulPix(i, k) { this.r[i] *= k; this.g[i] *= k; this.b[i] *= k; }
}

// Relevo: normal a partir da altura (com wrap), luz do canto superior esquerdo.
export function finalize(t, { bump = 1, ambient = 0.62, diffuse = 0.48, spec = 0, gamma = 1, wrapX = true, wrapY = true, contrast = 1 } = {}) {
  const { w, h, ht } = t;
  const L = [-0.55, -0.62, 0.56];
  const ll = Math.hypot(...L); L[0] /= ll; L[1] /= ll; L[2] /= ll;
  const out = new Uint8ClampedArray(w * h * 4);
  const scale = bump * (w / 256);
  for (let y = 0; y < h; y++) {
    const yu = wrapY ? (y - 1 + h) % h : Math.max(0, y - 1), yd = wrapY ? (y + 1) % h : Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xl = wrapX ? (x - 1 + w) % w : Math.max(0, x - 1), xr = wrapX ? (x + 1) % w : Math.min(w - 1, x + 1);
      const i = y * w + x;
      const dx = (ht[y * w + xr] - ht[y * w + xl]) * scale;
      const dy = (ht[yd * w + x] - ht[yu * w + x]) * scale;
      let nx = -dx, ny = -dy, nz = 1;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const lam = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      let k = (ambient + diffuse * lam) * t.ao[i];
      let s = 0;
      if (spec > 0) { const hz = nz * 0.9 + 0.1; s = Math.pow(Math.max(0, lam * hz), 24) * spec; }
      let r = t.r[i] * k + s, g = t.g[i] * k + s, b = t.b[i] * k + s;
      if (contrast !== 1) { r = (r - 0.5) * contrast + 0.5; g = (g - 0.5) * contrast + 0.5; b = (b - 0.5) * contrast + 0.5; }
      if (gamma !== 1) { r = Math.pow(Math.max(0, r), gamma); g = Math.pow(Math.max(0, g), gamma); b = Math.pow(Math.max(0, b), gamma); }
      const o = i * 4;
      out[o] = r * 255; out[o + 1] = g * 255; out[o + 2] = b * 255; out[o + 3] = 255;
    }
  }
  return out;
}

// Ruído de grão fino (barato) para quebrar superfícies lisas
export function grain(t, amount = 0.05, seed = 7) {
  const rnd = mulberry32(seed);
  for (let i = 0; i < t.r.length; i++) {
    const k = 1 + (rnd() - 0.5) * amount;
    t.r[i] *= k; t.g[i] *= k; t.b[i] *= k;
  }
}

// Variação em larga escala (manchas) — multiplica a cor
export function blotch(t, P, { freq = 3, oct = 3, amount = 0.12, tint = null } = {}) {
  const { w, h } = t;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = P.fbm(x / w, y / h, freq, oct);
    const i = y * w + x;
    const k = 1 + n * amount;
    t.r[i] *= k; t.g[i] *= k; t.b[i] *= k;
    if (tint && n > 0.15) t.blend(i, tint, Math.min(0.35, (n - 0.15) * 0.9));
  }
}

// Desenha círculo suave na altura/cor (com wrap) — para pedrinhas, folhas etc.
export function stampDisc(t, cx, cy, r, { color = null, alpha = 1, height = null, hmode = "max", soft = 0.35, ao = 0 } = {}) {
  const { w, h } = t;
  const R = Math.ceil(r + 1);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = Math.hypot(dx + 0.5 - (cx - Math.floor(cx)), dy + 0.5 - (cy - Math.floor(cy))) / r;
    if (d > 1) continue;
    const x = (((Math.floor(cx) + dx) % w) + w) % w, y = (((Math.floor(cy) + dy) % h) + h) % h;
    const i = y * w + x;
    const edge = smoothstep(1, 1 - soft, d);
    if (color) t.blend(i, color, alpha * edge);
    if (height != null) {
      const hv = height * Math.sqrt(Math.max(0, 1 - d * d));
      t.ht[i] = hmode === "max" ? Math.max(t.ht[i], hv) : t.ht[i] + hv * edge;
    }
    if (ao) t.ao[i] *= 1 - ao * (1 - edge);
  }
}

// Elipse rotacionada (folhas, gravetos)
export function stampEllipse(t, cx, cy, rx, ry, ang, { color, alpha = 1, height = null, soft = 0.3 } = {}) {
  const { w, h } = t;
  const R = Math.ceil(Math.max(rx, ry) + 1);
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const px = dx + 0.5 - (cx - Math.floor(cx)), py = dy + 0.5 - (cy - Math.floor(cy));
    const lx = (px * c + py * s) / rx, ly = (-px * s + py * c) / ry;
    const d = Math.hypot(lx, ly);
    if (d > 1) continue;
    const x = (((Math.floor(cx) + dx) % w) + w) % w, y = (((Math.floor(cy) + dy) % h) + h) % h;
    const i = y * w + x;
    const edge = smoothstep(1, 1 - soft, d);
    if (color) t.blend(i, color, alpha * edge);
    if (height != null) t.ht[i] = Math.max(t.ht[i], height * Math.sqrt(Math.max(0, 1 - d * d)));
  }
}

// Linha (rachaduras, frestas), com wrap
export function stampLine(t, x0, y0, x1, y1, width, { color, alpha = 1, depth = 0 } = {}) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len / Math.max(0.5, width * 0.5)));
  for (let k = 0; k <= steps; k++) {
    const x = x0 + ((x1 - x0) * k) / steps, y = y0 + ((y1 - y0) * k) / steps;
    stampDisc(t, x, y, width / 2 + 0.5, { color, alpha, soft: 0.6 });
    if (depth) {
      const R = Math.ceil(width / 2 + 1);
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > width / 2 + 0.5) continue;
        const xx = (((Math.round(x) + dx) % t.w) + t.w) % t.w, yy = (((Math.round(y) + dy) % t.h) + t.h) % t.h;
        const i = yy * t.w + xx;
        t.ht[i] = Math.min(t.ht[i], t.ht[i] - depth * (1 - d / (width / 2 + 0.5)));
      }
    }
  }
}

// Rachadura ramificada aleatória
export function crack(t, rnd, x, y, len, ang, width, color, depth = 0.25) {
  let px = x, py = y, a = ang;
  const seg = Math.max(2, t.w / 90);
  for (let s = 0; s < len / seg; s++) {
    a += (rnd() - 0.5) * 0.9;
    const nx = px + Math.cos(a) * seg, ny = py + Math.sin(a) * seg;
    stampLine(t, px, py, nx, ny, Math.max(0.6, width * (1 - s / (len / seg)) ), { color, alpha: 0.75, depth });
    if (rnd() < 0.08) crack(t, rnd, nx, ny, len * 0.4, a + (rnd() < 0.5 ? 0.8 : -0.8), width * 0.6, color, depth * 0.7);
    px = nx; py = ny;
  }
}

// Variação de cor por elemento (pedra, tábua)
export function varyColor(base, rnd, { light = 0.12, hue = 0.04 } = {}) {
  const k = 1 + (rnd() - 0.5) * 2 * light;
  const h = (rnd() - 0.5) * 2 * hue;
  return [clamp01(base[0] * k * (1 + h)), clamp01(base[1] * k), clamp01(base[2] * k * (1 - h))];
}

export function toImageData(t, opts) {
  return new ImageData(finalize(t, opts), t.w, t.h);
}
