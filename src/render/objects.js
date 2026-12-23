// Rasterização dos objetos com cache por resolução + sombra.
import { ASSETS } from "../assets/index.js";
import { K } from "../assets/kit.js";
import { hashStr } from "../core/rng.js";

const BUCKETS = [24, 48, 96, 160, 256, 400];
const cache = new Map();
let bytes = 0;
const LIMIT = 280 * 1024 * 1024;
const PAD = 0.18;

export function bucketFor(scale) {
  for (const b of BUCKETS) if (b >= scale * 0.95) return b;
  return BUCKETS[BUCKETS.length - 1];
}

export function assetRaster(asset, variant = 0, color = null, scale = 64) {
  const res = bucketFor(scale);
  const v = asset.variants > 1 ? ((variant % asset.variants) + asset.variants) % asset.variants : 0;
  const key = `${asset.id}|${v}|${color || ""}|${res}`;
  const hit = cache.get(key);
  if (hit) { hit.last = performance.now(); return hit; }
  const [w, h] = asset.size;
  const cw = Math.max(2, Math.ceil((w + PAD * 2) * res)), ch = Math.max(2, Math.ceil((h + PAD * 2) * res));
  const cv = new OffscreenCanvas(cw, ch);
  const ctx = cv.getContext("2d");
  ctx.setTransform(res, 0, 0, res, cw / 2, ch / 2);
  const k = new K(ctx, { seed: hashStr(asset.id) + v * 7919 + 13, color, res });
  try { asset.draw(k, w, h); } catch (e) { console.error("[asset]", asset.id, e); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let shadow = null;
  if (asset.shadow > 0) {
    shadow = new OffscreenCanvas(cw, ch);
    const s = shadow.getContext("2d");
    s.filter = `brightness(0) blur(${Math.max(0.8, res * 0.045 * Math.min(2, asset.shadow))}px)`;
    s.drawImage(cv, 0, 0);
  }
  const entry = { canvas: cv, shadow, cw, ch, wc: cw / res, hc: ch / res, res, last: performance.now(), bytes: cw * ch * 4 * (shadow ? 2 : 1) };
  cache.set(key, entry);
  bytes += entry.bytes;
  if (bytes > LIMIT) trim();
  return entry;
}

function trim() {
  const entries = [...cache.entries()].sort((a, b) => a[1].last - b[1].last);
  for (const [k, e] of entries) {
    if (bytes < LIMIT * 0.75) break;
    cache.delete(k); bytes -= e.bytes;
  }
}
export function clearAssetCache(id = null) {
  for (const [k, e] of [...cache.entries()]) if (!id || k.startsWith(id + "|")) { cache.delete(k); bytes -= e.bytes; }
}

// Desenha um objeto (ctx em unidades de célula)
export function drawObject(ctx, o, scale, { shadowPass = false, alpha = 1 } = {}) {
  const a = ASSETS[o.asset];
  if (!a) return;
  const sc = (o.scale || 1);
  const r = assetRaster(a, o.variant || 0, a.colorable ? (o.color || a.colorable) : null, scale * sc);
  const rot = ((o.rot || 0) * Math.PI) / 180;
  const fx = o.flip ? -1 : 1;
  if (shadowPass) {
    if (!r.shadow || o.shadow === false) return;
    const high = (o.layer ?? a.layer) >= 700;
    const off = (high ? 0.22 : 0.07) * Math.max(0.6, sc) * Math.max(0.6, a.shadow);
    ctx.save();
    ctx.globalAlpha = (high ? 0.42 : 0.5) * Math.min(1, a.shadow) * alpha;
    ctx.translate(o.x + off, o.y + off * 1.25);
    ctx.rotate(rot);
    ctx.scale(fx * sc, sc);
    ctx.drawImage(r.shadow, -r.wc / 2, -r.hc / 2, r.wc, r.hc);
    ctx.restore();
    return;
  }
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.translate(o.x, o.y);
  ctx.rotate(rot);
  ctx.scale(fx * sc, sc);
  ctx.drawImage(r.canvas, -r.wc / 2, -r.hc / 2, r.wc, r.hc);
  ctx.restore();
}

// Caixa orientada do objeto (para seleção)
export function objectCorners(o) {
  const a = ASSETS[o.asset];
  const [w, h] = a ? a.size : [1, 1];
  const sc = o.scale || 1;
  const rot = ((o.rot || 0) * Math.PI) / 180;
  const c = Math.cos(rot), s = Math.sin(rot);
  const hw = (w * sc) / 2, hh = (h * sc) / 2;
  return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [o.x + x * c - y * s, o.y + x * s + y * c]);
}

// Teste de clique com precisão de pixel (alfa > 0)
export function objectHit(o, px, py, scale = 64) {
  const a = ASSETS[o.asset];
  if (!a) return false;
  const sc = o.scale || 1;
  const rot = ((o.rot || 0) * Math.PI) / 180;
  const dx = px - o.x, dy = py - o.y;
  const c = Math.cos(-rot), s = Math.sin(-rot);
  let lx = (dx * c - dy * s) / sc, ly = (dx * s + dy * c) / sc;
  if (o.flip) lx = -lx;
  const [w, h] = a.size;
  if (Math.abs(lx) > w / 2 + 0.05 || Math.abs(ly) > h / 2 + 0.05) return false;
  const r = assetRaster(a, o.variant || 0, a.colorable ? (o.color || a.colorable) : null, 48);
  const ix = Math.floor((lx + r.wc / 2) * r.res), iy = Math.floor((ly + r.hc / 2) * r.res);
  try {
    const d = r.canvas.getContext("2d").getImageData(Math.max(0, ix - 1), Math.max(0, iy - 1), 3, 3).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 30) return true;
    return false;
  } catch { return true; }
}
