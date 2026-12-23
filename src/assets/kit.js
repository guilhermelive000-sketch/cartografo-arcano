// Kit de desenho de objetos (contexto em unidades de célula, origem no centro do objeto).
import { mulberry32 } from "../core/rng.js";

export const OUT = "#1b140f";
export const LW = 0.03;

export function hexToRgb(c) {
  const s = c.replace("#", "");
  const n = parseInt(s.length === 3 ? s.split("").map((x) => x + x).join("") : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function sh(c, k) {
  const [r, g, b] = hexToRgb(c);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function mix(c1, c2, t) {
  const a = hexToRgb(c1), b = hexToRgb(c2);
  const h = (v) => Math.round(v).toString(16).padStart(2, "0");
  return "#" + h(a[0] + (b[0] - a[0]) * t) + h(a[1] + (b[1] - a[1]) * t) + h(a[2] + (b[2] - a[2]) * t);
}
export const rgba = (c, a) => { const [r, g, b] = hexToRgb(c); return `rgba(${r},${g},${b},${a})`; };

export class K {
  constructor(ctx, { seed = 1, color = null, res = 128 } = {}) {
    this.c = ctx;
    this.r = mulberry32(seed);
    this.color = color;
    this.res = res;
  }
  rnd(a = 0, b = 1) { return a + (b - a) * this.r(); }
  pick(arr) { return arr[Math.floor(this.r() * arr.length) % arr.length]; }
  // ---- caminhos ----
  rr(x, y, w, h, r = 0.05) {
    const c = this.c; r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
    return this;
  }
  circ(x, y, r) { this.c.beginPath(); this.c.arc(x, y, r, 0, Math.PI * 2); return this; }
  ell(x, y, rx, ry, rot = 0) { this.c.beginPath(); this.c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); return this; }
  poly(pts, close = true) { const c = this.c; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (close) c.closePath(); return this; }
  // contorno irregular (pedras, arbustos, copas)
  blob(x, y, r, irr = 0.15, n = 14, rot = 0) {
    const pts = [];
    const ph = this.rnd(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      const k = 1 + (Math.sin(a * 3 + ph) * 0.4 + (this.r() - 0.5)) * irr;
      pts.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]);
    }
    const c = this.c;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (i === 0) c.moveTo(mx, my); else c.quadraticCurveTo(p[0], p[1], mx, my);
    }
    const p = pts[0], q = pts[1];
    c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    c.closePath();
    return this;
  }
  // ---- preenchimentos ----
  fill(style) { this.c.fillStyle = style; this.c.fill(); return this; }
  stroke(color = OUT, lw = LW) { this.c.lineWidth = lw; this.c.strokeStyle = color; this.c.lineJoin = "round"; this.c.lineCap = "round"; this.c.stroke(); return this; }
  fs(style, color = OUT, lw = LW) { return this.fill(style).stroke(color, lw); }
  lin(x0, y0, x1, y1, stops) { const g = this.c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
  rad(x, y, r0, r1, stops, fx = null, fy = null) { const g = this.c.createRadialGradient(fx ?? x, fy ?? y, r0, x, y, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
  // gradiente "iluminado" (claro em cima/esquerda)
  lit(base, x, y, w, h, k1 = 1.18, k2 = 0.78) { return this.lin(x, y, x + w, y + h, [[0, sh(base, k1)], [0.55, base], [1, sh(base, k2)]]); }
  sphere(x, y, r, base, k1 = 1.3, k2 = 0.6) { return this.rad(x, y, r * 0.05, r * 1.05, [[0, sh(base, k1)], [0.6, base], [1, sh(base, k2)]], x - r * 0.35, y - r * 0.35); }
  line(x0, y0, x1, y1, color = OUT, lw = LW) { const c = this.c; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = lw; c.strokeStyle = color; c.lineCap = "round"; c.stroke(); return this; }
  // tábua de madeira com veios
  wood(x, y, w, h, { base = "#8a5c36", dark = "#5a3a20", dir = "h", planks = 0, r = 0.03, out = true, grain = true } = {}) {
    const c = this.c;
    this.rr(x, y, w, h, r).fill(this.lit(base, x, y, w, h));
    c.save(); this.rr(x, y, w, h, r); c.clip();
    if (grain) {
      c.strokeStyle = sh(dark, 1.0); c.globalAlpha = 0.28; c.lineWidth = Math.min(w, h) * 0.025 + 0.004;
      const n = Math.round((dir === "h" ? h : w) * 22) + 2;
      for (let i = 0; i < n; i++) {
        const t = (i + this.r() * 0.8) / n;
        c.beginPath();
        if (dir === "h") { const yy = y + t * h; c.moveTo(x, yy); c.bezierCurveTo(x + w * 0.3, yy + this.rnd(-0.02, 0.02), x + w * 0.7, yy + this.rnd(-0.02, 0.02), x + w, yy); }
        else { const xx = x + t * w; c.moveTo(xx, y); c.bezierCurveTo(xx + this.rnd(-0.02, 0.02), y + h * 0.3, xx + this.rnd(-0.02, 0.02), y + h * 0.7, xx, y + h); }
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    if (planks > 1) {
      c.strokeStyle = sh(dark, 0.7); c.lineWidth = 0.018;
      for (let i = 1; i < planks; i++) {
        c.beginPath();
        if (dir === "h") { const yy = y + (h * i) / planks; c.moveTo(x, yy); c.lineTo(x + w, yy); }
        else { const xx = x + (w * i) / planks; c.moveTo(xx, y); c.lineTo(xx, y + h); }
        c.stroke();
      }
    }
    c.restore();
    if (out) this.rr(x, y, w, h, r).stroke();
    return this;
  }
  metal(x, y, w, h, base = "#6d7178", r = 0.02) {
    this.rr(x, y, w, h, r).fill(this.lin(x, y, x + w * 0.3, y + h, [[0, sh(base, 1.35)], [0.5, base], [1, sh(base, 0.6)]])).stroke(OUT, LW * 0.8);
    return this;
  }
  // sombreamento interno suave (borda escura) para dar volume
  innerShade(pathFn, alpha = 0.35, width = 0.12) {
    const c = this.c;
    c.save(); pathFn(); c.clip();
    pathFn(); c.lineWidth = width; c.strokeStyle = `rgba(0,0,0,${alpha})`; c.filter = `blur(${Math.max(0.5, width * this.res * 0.25)}px)`;
    c.stroke(); c.filter = "none"; c.restore();
    return this;
  }
  // pontinhos de textura
  speckle(x, y, w, h, n, color, size = 0.015, alpha = 0.5) {
    const c = this.c;
    c.fillStyle = color; c.globalAlpha = alpha;
    for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x + this.r() * w, y + this.r() * h, size * (0.5 + this.r()), 0, Math.PI * 2); c.fill(); }
    c.globalAlpha = 1;
    return this;
  }
  // ---- natureza ----
  rock(x, y, r, base = "#7d776f", irr = 0.22) {
    this.blob(x, y, r, irr, 11, this.rnd(0, 6)).fill(this.sphere(x, y, r, base, 1.35, 0.55)).stroke(OUT, LW * 0.9);
    // facetas
    const c = this.c;
    c.save(); this.blob(x, y, r, irr * 0.2, 8); c.clip();
    c.strokeStyle = sh(base, 0.6); c.globalAlpha = 0.45; c.lineWidth = 0.02;
    for (let i = 0; i < 3; i++) { const a = this.rnd(0, 6.28); c.beginPath(); c.moveTo(x + Math.cos(a) * r * 0.1, y + Math.sin(a) * r * 0.1); c.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); c.stroke(); }
    c.globalAlpha = 1; c.restore();
    return this;
  }
  // copa de árvore em camadas
  canopy(x, y, r, pal, { lobes = 9, irr = 0.28, leafDots = 260, dark = null } = {}) {
    const c = this.c;
    const [base, light, darkC] = pal;
    // base escura
    this.blob(x, y, r, irr * 0.6, 18).fill(dark || sh(base, 0.55)).stroke(OUT, LW);
    // lóbulos
    const lob = [];
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + this.rnd(-0.3, 0.3);
      const d = r * this.rnd(0.35, 0.6);
      lob.push([x + Math.cos(a) * d, y + Math.sin(a) * d, r * this.rnd(0.38, 0.55)]);
    }
    lob.push([x, y, r * 0.55]);
    lob.sort((p, q) => (q[0] + q[1]) - (p[0] + p[1]));
    for (const [lx, ly, lr] of lob) {
      this.blob(lx, ly, lr, irr, 12).fill(this.rad(lx, ly, lr * 0.05, lr, [[0, light], [0.55, base], [1, darkC]], lx - lr * 0.4, ly - lr * 0.4));
      c.globalAlpha = 0.5; this.stroke(sh(darkC, 0.6), LW * 0.6); c.globalAlpha = 1;
    }
    // folhas
    c.save(); this.blob(x, y, r * 0.98, irr * 0.6, 18); c.clip();
    for (let i = 0; i < leafDots; i++) {
      const a = this.rnd(0, 6.28), d = r * Math.sqrt(this.r());
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const litK = ((x - px) + (y - py)) / (2 * r); // mais claro em cima/esquerda
      c.fillStyle = litK > 0.05 ? light : litK < -0.2 ? darkC : base;
      c.globalAlpha = 0.55;
      c.beginPath(); c.ellipse(px, py, r * 0.07, r * 0.045, this.rnd(0, 6.28), 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1; c.restore();
    return this;
  }
  flame(x, y, r) {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = "lighter";
    this.circ(x, y, r * 2.2).fill(this.rad(x, y, 0, r * 2.2, [[0, "rgba(255,170,60,0.55)"], [1, "rgba(255,120,20,0)"]]));
    c.restore();
    for (const [k, col] of [[1, "#c2410c"], [0.72, "#f97316"], [0.45, "#fbbf24"], [0.22, "#fff7d6"]]) {
      this.blob(x, y + r * 0.08 * (1 - k), r * k, 0.3, 9).fill(col);
    }
    return this;
  }
  glow(x, y, r, color = "#ffb347", a = 0.5) {
    const c = this.c; c.save(); c.globalCompositeOperation = "lighter";
    this.circ(x, y, r).fill(this.rad(x, y, 0, r, [[0, rgba(color, a)], [1, rgba(color, 0)]]));
    c.restore(); return this;
  }
  tint(fallback) { return this.color || fallback; }
}
