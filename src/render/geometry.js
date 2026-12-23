// Geometria derivada do documento, com cache por versão.
import { dist, dot, cross, miterOffsets, visibilityPolygon, ringToPath, chaikin, samplePolyline, simplify } from "../core/geom.js";
import { traceContours, MASK_RES, Mask } from "../core/mask.js";
import { makePerlin, smoothstep } from "../core/noise.js";
import { WALL_STYLES } from "../texgen/index.js";
import { PORTAL_KINDS } from "./portals.js";

const caches = new WeakMap();
const versions = new WeakMap();
const WN = makePerlin(4242);

function V(L) {
  let v = versions.get(L);
  if (!v) { v = { buildings: 1, walls: 1, portals: 1, lights: 1, objects: 1, paths: 1, patterns: 1, roofs: 1, labels: 1, cave: 1, water: 1, terrain: 1, rooms: 1, notes: 1, all: 1 }; versions.set(L, v); }
  return v;
}
export function bumpVersions(L, kinds) {
  const v = V(L);
  if (!kinds) { for (const k of Object.keys(v)) v[k]++; return; }
  for (const k of kinds) if (k in v) v[k]++;
  v.all++;
}
function C(L) {
  let c = caches.get(L);
  if (!c) { c = {}; caches.set(L, c); }
  return c;
}
function memo(L, name, deps, fn) {
  const c = C(L), v = V(L);
  const key = deps.map((d) => (typeof d === "string" ? v[d] : d)).join("|");
  const e = c[name];
  if (e && e.key === key) return e.val;
  const val = fn();
  c[name] = { key, val };
  return val;
}

export const wallStyle = (id) => WALL_STYLES[id] || WALL_STYLES.pedra;

// ---- Paredes cortadas pelas portas ----
function portalCutsOnSegment(a, b, portals) {
  const L = dist(a, b);
  if (L < 1e-6) return [];
  const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const segAng = Math.atan2(dir[1], dir[0]);
  const cuts = [];
  for (const p of portals) {
    if (p.free) continue;
    const rel = [p.x - a[0], p.y - a[1]];
    const along = dot(rel, dir), off = Math.abs(cross(dir, rel));
    if (off > 0.2) continue;
    const pa = ((p.angle || 0) * Math.PI) / 180;
    if (Math.abs(Math.sin(pa - segAng)) > 0.3) continue;
    const hw = (p.width || 1) / 2;
    const lo = along - hw, hi = along + hw;
    if (hi <= 0.001 || lo >= L - 0.001) continue;
    cuts.push([Math.max(0, lo), Math.min(L, hi)]);
  }
  return cuts;
}

function cutRun(run, portals) {
  const pts = run.pts, n = pts.length, closed = run.closed;
  if (n < 2) return [];
  const segN = closed ? n : n - 1;
  const segStart = [], segLen = [];
  let total = 0;
  for (let i = 0; i < segN; i++) { segStart.push(total); const l = dist(pts[i], pts[(i + 1) % n]); segLen.push(l); total += l; }
  let cuts = [];
  for (let i = 0; i < segN; i++) for (const c of portalCutsOnSegment(pts[i], pts[(i + 1) % n], portals)) cuts.push([c[0] + segStart[i], c[1] + segStart[i]]);
  if (!cuts.length) return [{ pts, closed, style: run.style, src: run.src }];
  cuts.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const c of cuts) { if (merged.length && c[0] <= merged[merged.length - 1][1] + 1e-6) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], c[1]); else merged.push([c[0], c[1]]); }
  const spans = [];
  if (closed) {
    for (let i = 0; i < merged.length; i++) {
      const s0 = merged[i][1], s1 = i + 1 < merged.length ? merged[i + 1][0] : merged[0][0] + total;
      if (s1 - s0 > 1e-4) spans.push([s0, s1]);
    }
  } else {
    let s = 0;
    for (const [c0, c1] of merged) { if (c0 - s > 1e-4) spans.push([s, c0]); s = c1; }
    if (total - s > 1e-4) spans.push([s, total]);
  }
  const at = (g) => {
    g = closed ? ((g % total) + total) % total : Math.max(0, Math.min(total, g));
    let i = 0;
    while (i < segN - 1 && g > segStart[i] + segLen[i]) i++;
    const t = segLen[i] ? (g - segStart[i]) / segLen[i] : 0;
    const a = pts[i], b = pts[(i + 1) % n];
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], i };
  };
  const out = [];
  for (const [s0, s1] of spans) {
    const poly = [at(s0).p];
    // vértices intermediados
    const verts = [];
    for (let k = 0; k < segN * 2; k++) {
      const vi = k % segN;
      const g = segStart[vi] + (k >= segN ? total : 0);
      if (g > s0 + 1e-6 && g < s1 - 1e-6) verts.push([g, pts[vi]]);
    }
    verts.sort((x, y) => x[0] - y[0]);
    for (const [, p] of verts) poly.push(p);
    poly.push(at(s1).p);
    out.push({ pts: poly, closed: false, style: run.style, src: run.src, cut: true });
  }
  return out;
}

export function wallPieces(L) {
  return memo(L, "wallPieces", ["buildings", "walls", "portals"], () => {
    const runs = [];
    for (const b of L.buildings) {
      if (!b.wall || b.wall === "none") continue;
      for (const poly of b.poly) for (const ring of poly) runs.push({ pts: ring, closed: true, style: b.wall, src: b });
    }
    for (const w of L.walls) if (w.points?.length >= 2) runs.push({ pts: w.points, closed: !!w.closed, style: w.style || "pedra", src: w, free: true });
    const pieces = [];
    for (const r of runs) for (const p of cutRun(r, L.portals)) {
      const st = wallStyle(p.style);
      const half = (r.src.thick || st.thick) / 2;
      const off = miterOffsets(p.pts, p.closed, half, 2.5);
      const quads = [];
      const segN = p.closed ? p.pts.length : p.pts.length - 1;
      let acc = 0;
      for (let i = 0; i < segN; i++) {
        const j = (i + 1) % p.pts.length;
        const a = p.pts[i], b = p.pts[j];
        const len = dist(a, b);
        quads.push({ poly: [off.L[i], off.L[j], off.R[j], off.R[i]], a, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), u: acc, len });
        acc += len;
      }
      const outline = new Path2D();
      if (p.closed) { ringToPath(outline, off.L); ringToPath(outline, off.R); }
      else ringToPath(outline, off.L.concat(off.R.slice().reverse()));
      pieces.push({ ...p, half, quads, outline, L: off.L, R: off.R, free: !!r.free, styleDef: st });
    }
    return pieces;
  });
}

// Segmentos que bloqueiam luz/visão (paredes, portas fechadas, cavernas)
export function blockingSegments(L) {
  return memo(L, "blockSegs", ["buildings", "walls", "portals", "cave"], () => {
    const segs = [];
    for (const p of wallPieces(L)) {
      const n = p.pts.length, m = p.closed ? n : n - 1;
      for (let i = 0; i < m; i++) { const a = p.pts[i], b = p.pts[(i + 1) % n]; segs.push([a[0], a[1], b[0], b[1]]); }
    }
    for (const p of L.portals) {
      const k = PORTAL_KINDS[p.kind];
      if (!k || !k.blocksLight || p.open) continue;
      const a = ((p.angle || 0) * Math.PI) / 180, hw = (p.width || 1) / 2;
      segs.push([p.x - Math.cos(a) * hw, p.y - Math.sin(a) * hw, p.x + Math.cos(a) * hw, p.y + Math.sin(a) * hw]);
    }
    const cave = caveGeometry(L);
    if (cave) for (const r of cave.carvedRings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; segs.push([a[0], a[1], b[0], b[1]]); }
    return segs;
  });
}

export function lightPolygon(L, light) {
  const c = C(L);
  if (!c.lightPolys) c.lightPolys = new Map();
  const v = V(L);
  const key = `${v.buildings}|${v.walls}|${v.portals}|${v.cave}|${light.x}|${light.y}|${light.radius}`;
  const e = c.lightPolys.get(light.id);
  if (e && e.key === key) return e.path;
  const poly = visibilityPolygon([light.x, light.y], blockingSegments(L), light.radius || 4);
  const path = ringToPath(new Path2D(), poly);
  c.lightPolys.set(light.id, { key, path });
  return path;
}

// ---- Contornos com borda irregular (pedra) ----
function jitterRing(amp, spacing = 0.14, freq = 1.3) {
  return (ring) => {
    const s = samplePolyline(ring, spacing, true).map((q) => q.p);
    if (s.length < 6) return ring;
    const n = s.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = s[i], a = s[(i - 1 + n) % n], b = s[(i + 1) % n];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const d = WN.world(p[0] * freq, p[1] * freq, 3) * amp;
      out.push([p[0] + nx * d, p[1] + ny * d]);
    }
    return out;
  };
}

function maxMask(a, b) {
  if (!a) return b; if (!b) return a;
  const m = new Mask(a.w, a.h);
  for (let i = 0; i < m.data.length; i++) m.data[i] = Math.max(a.data[i], b.data[i]);
  return m;
}

export function dilateMask(m, radiusPx) {
  // distância chamfer aproximada a partir dos pixels "dentro"
  const { w, h, data } = m;
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = data[i] > 127 ? 0 : INF;
  const a = 1, b = 1.4142;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + a);
    if (y > 0) { v = Math.min(v, d[i - w] + a); if (x > 0) v = Math.min(v, d[i - w - 1] + b); if (x < w - 1) v = Math.min(v, d[i - w + 1] + b); }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + a);
    if (y < h - 1) { v = Math.min(v, d[i + w] + a); if (x < w - 1) v = Math.min(v, d[i + w + 1] + b); if (x > 0) v = Math.min(v, d[i + w - 1] + b); }
    d[i] = v;
  }
  const out = new Mask(w, h);
  for (let i = 0; i < d.length; i++) {
    const nx = WN.world((i % w) / MASK_RES * 0.7, Math.floor(i / w) / MASK_RES * 0.7, 2);
    const r = radiusPx * (1 + nx * 0.35);
    out.data[i] = d[i] <= r ? 255 : d[i] <= r + 2 ? 128 : 0;
  }
  return out;
}

export function caveGeometry(L) {
  const cave = L.cave;
  const hasDug = cave.dug && !cave.dug.isEmpty();
  if (!hasDug && !cave.filled) return null;
  const dv = cave.dug?.cv || 0, ov = cave.open?.cv || 0;
  return memo(L, "cave", ["cave", dv, ov, cave.fill || "all", cave.band || 2], () => {
    const jit = jitterRing(0.09, 0.12, 1.4);
    const dugRings = hasDug ? traceContours(cave.dug, { jitter: jit, smooth: 1 }) : [];
    const carved = maxMask(cave.dug, cave.open);
    const carvedRings = carved && !carved.isEmpty() ? traceContours(carved, { jitter: jit, smooth: 1 }) : [];
    let outerRings = null;
    if ((cave.fill || "all") === "band" && carved && !carved.isEmpty()) {
      const dil = dilateMask(carved, (cave.band || 2) * MASK_RES);
      outerRings = traceContours(dil, { jitter: jitterRing(0.12, 0.15, 0.9), smooth: 2 });
    }
    const toPath = (rings) => { const p = new Path2D(); for (const r of rings) ringToPath(p, r); return p; };
    return { dugRings, carvedRings, outerRings, dugPath: toPath(dugRings), carvedPath: toPath(carvedRings), outerPath: outerRings ? toPath(outerRings) : null };
  });
}

export function waterGeometry(L) {
  const m = L.water.mask;
  if (!m || m.isEmpty()) return null;
  return memo(L, "water", ["water", m.cv], () => {
    const rings = traceContours(m, { smooth: 2, tol: 0.02, jitter: jitterRing(0.035, 0.15, 1.1) });
    const path = new Path2D();
    for (const r of rings) ringToPath(path, r);
    return { rings, path };
  });
}

// ---- Alfa do terreno (bordas orgânicas) ----
export function terrainAlpha(L, idx) {
  const layer = L.terrain.layers[idx];
  const m = layer?.mask;
  if (!m || m.isEmpty()) return null;
  const c = C(L);
  if (!c.tAlpha) c.tAlpha = {};
  let e = c.tAlpha[idx];
  const A = m.w * m.h > 2.5e6 ? 1 : 2; // fator de ampliação sobre a máscara (16 -> 32 px/célula)
  if (!e || e.mask !== m || e.A !== A) {
    const cv = new OffscreenCanvas(m.w * A, m.h * A);
    e = c.tAlpha[idx] = { mask: m, A, canvas: cv, ctx: cv.getContext("2d"), version: -1, dirty: null };
    e.full = true;
  }
  if (e.version !== m.version) {
    const rect = e.full ? { x0: 0, y0: 0, x1: m.w, y1: m.h } : (e.pendingRect || { x0: 0, y0: 0, x1: m.w, y1: m.h });
    updateAlpha(e, m, rect);
    e.version = m.version; e.full = false; e.pendingRect = null;
  }
  return e;
}
export function markTerrainDirty(L, idx, rectMaskPx) {
  const e = C(L).tAlpha?.[idx];
  if (!e) return;
  const r = e.pendingRect;
  e.pendingRect = r ? { x0: Math.min(r.x0, rectMaskPx.x0), y0: Math.min(r.y0, rectMaskPx.y0), x1: Math.max(r.x1, rectMaskPx.x1), y1: Math.max(r.y1, rectMaskPx.y1) } : rectMaskPx;
}
function updateAlpha(e, m, rect) {
  const A = e.A;
  const x0 = Math.max(0, rect.x0 - 2) * A, y0 = Math.max(0, rect.y0 - 2) * A;
  const x1 = Math.min(m.w, rect.x1 + 2) * A, y1 = Math.min(m.h, rect.y1 + 2) * A;
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  const img = e.ctx.createImageData(w, h);
  const d = img.data;
  const inv = 1 / (MASK_RES * A);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = (x0 + x + 0.5) / A, py = (y0 + y + 0.5) / A;
    const mv = m.sample(px, py) / 255;
    let a;
    if (mv <= 0.003) a = 0;
    else if (mv >= 0.997) a = 1;
    else {
      const cx = (x0 + x) * inv, cy = (y0 + y) * inv;
      const n = WN.world(cx * 1.6, cy * 1.6, 3) * 0.8 + WN.noise(cx * 7, cy * 7) * 0.35;
      a = smoothstep(0.1, 0.9, (mv - 0.5) * 2.4 + 0.5 + n * 0.42);
    }
    const o = (y * w + x) * 4;
    d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = a * 255;
  }
  e.ctx.putImageData(img, x0, y0);
}

export { chaikin, simplify };
