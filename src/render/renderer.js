// Renderizador: desenha uma região do mapa (em células) num contexto 2D, em qualquer escala.
import { patternFor, getTex } from "./textures.js";
import { wallPieces, caveGeometry, waterGeometry, terrainAlpha, lightPolygon, wallStyle } from "./geometry.js";
import { drawPortal, PORTAL_KINDS } from "./portals.js";
import { drawObject } from "./objects.js";
import { drawPath, PATH_STYLES } from "./paths.js";
import { drawWaterArea } from "./water.js";
import { drawRoof } from "./roofs.js";
import { ASSETS } from "../assets/index.js";
import { ROCK_STYLES, TEX } from "../texgen/index.js";
import { boundsOf } from "../core/ops.js";
import { boxesOverlap, growBox, multiToPath2D } from "../core/geom.js";
import { rgba } from "../assets/kit.js";

const pathCache = new WeakMap();
function buildingPath(b) {
  let e = pathCache.get(b);
  if (!e || e.poly !== b.poly) { e = { poly: b.poly, path: multiToPath2D(b.poly) }; pathCache.set(b, e); }
  return e.path;
}
function patternPolyPath(p) {
  let e = pathCache.get(p);
  if (!e || e.poly !== p.poly) { e = { poly: p.poly, path: multiToPath2D(p.poly) }; pathCache.set(p, e); }
  return e.path;
}

let scratch = null;
function getScratch(w, h) {
  if (!scratch || scratch.width < w || scratch.height < h) scratch = new OffscreenCanvas(Math.max(w, scratch?.width || 0), Math.max(h, scratch?.height || 0));
  const c = scratch.getContext("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.filter = "none";
  c.clearRect(0, 0, w, h);
  return c;
}
let scratch2 = null;
function getScratch2(w, h) {
  if (!scratch2 || scratch2.width < w || scratch2.height < h) scratch2 = new OffscreenCanvas(Math.max(w, scratch2?.width || 0), Math.max(h, scratch2?.height || 0));
  const c = scratch2.getContext("2d");
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.filter = "none";
  c.clearRect(0, 0, w, h);
  return c;
}

export const LAYER_ORDER = { belowWater: -200, belowFloor: -100 };

export function renderRegion(ctx, region, s, opts) {
  const { doc, level: L } = opts;
  const { x0, y0, x1, y1 } = region;
  const W = Math.ceil((x1 - x0) * s), H = Math.ceil((y1 - y0) * s);
  const cellT = (c = ctx) => c.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
  const fe = !!opts.forExport;
  const hidden = opts.hiddenLayers || new Set();
  const exclude = opts.exclude || null;
  const reg = growBox(region, 1.5);
  const vis = (coll, e) => (!exclude || !exclude.has(e.id)) && boxesOverlap(boundsOf(coll, e), reg);
  const blurPx = (c) => `blur(${Math.max(0.6, c * s)}px)`;

  ctx.save();
  cellT();
  ctx.beginPath(); ctx.rect(0, 0, doc.width, doc.height); ctx.clip();

  // ---- 1. base ----
  if (L.terrain.enabled) {
    const layers = L.terrain.layers;
    ctx.fillStyle = patternFor(ctx, layers[0].tex, s, fe);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let i = 1; i < layers.length; i++) {
      const ta = terrainAlpha(L, i);
      if (!ta) continue;
      const sc = getScratch(W, H);
      cellT(sc);
      sc.fillStyle = patternFor(sc, layers[i].tex, s, fe);
      sc.fillRect(x0, y0, x1 - x0, y1 - y0);
      sc.globalCompositeOperation = "destination-in";
      sc.imageSmoothingQuality = "high";
      sc.drawImage(ta.canvas, 0, 0, doc.width, doc.height);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(scratch, 0, 0, W, H, 0, 0, W, H); ctx.restore();
    }
    // variação de larga escala (quebra repetição)
    const macro = getTex("_macro", 4, false);
    if (macro) {
      ctx.save(); ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = 0.55;
      ctx.fillStyle = patternFor(ctx, "_macro", 4, false); ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
    }
  } else {
    ctx.fillStyle = L.background || "#121110";
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }

  const layered = (lo, hi) => drawLayerItems(ctx, L, lo, hi, s, opts, vis, hidden);

  // ---- 2. abaixo da água ----
  layered(-Infinity, -201);
  layered(-200, -151);
  // ---- 3. água ----
  const wg = waterGeometry(L);
  if (wg) drawWaterArea(ctx, wg, L.water.style, s, region, opts);
  for (const p of L.paths) if ((p.layer ?? PATH_STYLES[p.style]?.layer ?? 0) === -150 && !hidden.has(-150) && vis("paths", p)) drawPath(ctx, p, s, opts);
  // ---- 4. caverna ----
  drawCave(ctx, L, doc, region, s, opts);
  // ---- 5. abaixo do piso ----
  layered(-149, -1);
  // ---- 6. pisos ----
  for (const b of L.buildings) {
    if (!vis("buildings", b)) continue;
    const path = buildingPath(b);
    ctx.fillStyle = b.floor === "none" ? "rgba(0,0,0,0)" : patternFor(ctx, b.floor || "tabuas", s, fe);
    ctx.fill(path, "evenodd");
  }
  // sombra externa das construções em mapas de terreno
  // ---- 7. camadas do usuário ----
  layered(0, 699);
  // ---- 8. paredes ----
  drawWalls(ctx, L, s, opts, reg, blurPx);
  // ---- 9. acima das paredes ----
  layered(700, 899);
  // ---- 10. telhados ----
  if (opts.roofs !== false && !hidden.has("roofs")) {
    for (const r of L.roofs) if (!r.hidden && vis("roofs", r)) drawRoof(ctx, r, s, opts);
  }
  layered(900, Infinity);
  // ---- 11. iluminação ----
  if (opts.lighting && L.ambient?.enabled) drawLighting(ctx, L, region, s, W, H, cellT, opts);
  // ---- 12. textos ----
  if (opts.labels !== false && !hidden.has("labels")) for (const lb of L.labels) if (vis("labels", lb)) drawLabel(ctx, lb, s, x0, y0);
  // ---- 13. grade ----
  if (opts.grid) drawGrid(ctx, doc, region, s, opts.gridStyle || doc.grid);
  ctx.restore();
}

function drawLayerItems(ctx, L, lo, hi, s, opts, vis, hidden) {
  // padrões, depois caminhos, depois objetos (cada um em ordem de camada)
  const pats = L.patterns.filter((p) => { const ly = p.layer ?? 100; return ly >= lo && ly <= hi && !hidden.has(ly) && vis("patterns", p); });
  const paths = L.paths.filter((p) => { const ly = p.layer ?? PATH_STYLES[p.style]?.layer ?? 100; return ly !== -150 && ly >= lo && ly <= hi && !hidden.has(ly) && vis("paths", p); });
  const objs = L.objects.filter((o) => { const ly = o.layer ?? ASSETS[o.asset]?.layer ?? 200; return ly >= lo && ly <= hi && !hidden.has(ly) && vis("objects", o); });
  if (!pats.length && !paths.length && !objs.length) return;
  const layersPresent = [...new Set([...pats.map((p) => p.layer ?? 100), ...paths.map((p) => p.layer ?? PATH_STYLES[p.style]?.layer ?? 100), ...objs.map((o) => o.layer ?? ASSETS[o.asset]?.layer ?? 200)])].sort((a, b) => a - b);
  for (const ly of layersPresent) {
    for (const p of pats) if ((p.layer ?? 100) === ly) drawPattern(ctx, p, s, opts);
    for (const p of paths) if ((p.layer ?? PATH_STYLES[p.style]?.layer ?? 100) === ly) drawPath(ctx, p, s, opts);
    const os = objs.filter((o) => (o.layer ?? ASSETS[o.asset]?.layer ?? 200) === ly);
    for (const o of os) drawObject(ctx, o, s, { shadowPass: true });
    for (const o of os) drawObject(ctx, o, s);
  }
}

function drawPattern(ctx, p, s, opts) {
  const path = patternPolyPath(p);
  ctx.save();
  if (p.soft) { ctx.filter = `blur(${Math.max(0.6, p.soft * s * 0.3)}px)`; }
  ctx.globalAlpha = p.opacity ?? 1;
  ctx.fillStyle = patternFor(ctx, p.tex, s, opts.forExport, p.texRot || 0);
  ctx.fill(path, "evenodd");
  ctx.filter = "none";
  if (p.color) {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = p.color; ctx.globalAlpha = (p.opacity ?? 1) * 0.85;
    ctx.fill(path, "evenodd");
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.globalAlpha = 1;
  if (p.outline) { ctx.lineJoin = "round"; ctx.strokeStyle = p.outlineColor || "#1b140f"; ctx.lineWidth = p.outlineWidth || 0.05; ctx.stroke(path); }
  ctx.restore();
}

function drawCave(ctx, L, doc, region, s, opts) {
  const g = caveGeometry(L);
  if (!g) return;
  const rock = ROCK_STYLES[L.cave.style] || ROCK_STYLES.rocha_cinza;
  const rockTex = L.cave.style in TEX ? L.cave.style : "rocha_cinza";
  const fe = !!opts.forExport;
  const blur = (c) => `blur(${Math.max(0.6, c * s)}px)`;
  const band = (L.cave.fill || "all") === "band" && g.outerPath;
  const ringsPath = (rings) => { ctx.beginPath(); for (const r of rings) { r.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); } };

  // chão da caverna
  if (g.dugRings.length) {
    ctx.save();
    ctx.fillStyle = patternFor(ctx, L.cave.floor || "pedra_caverna", s, fe);
    ctx.fill(g.dugPath, "evenodd");
    ctx.restore();
  }
  // rocha (fora do escavado)
  ctx.save();
  ctx.beginPath();
  if (band) { for (const r of g.outerRings) { r.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); } }
  else ctx.rect(-2, -2, doc.width + 4, doc.height + 4);
  for (const r of g.carvedRings) { r.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); }
  ctx.save();
  if (band) {
    // sombra da massa rochosa sobre o terreno
    ctx.save(); ctx.translate(0.22, 0.28); ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.filter = blur(0.3); ctx.fill("evenodd"); ctx.restore();
  }
  ctx.fillStyle = patternFor(ctx, rockTex, s, fe);
  ctx.fill("evenodd");
  ctx.fillStyle = "rgba(6,6,8,0.24)"; ctx.fill("evenodd");
  ctx.clip("evenodd");
  // borda elevada (luz) ao redor das paredes, do lado da rocha
  ringsPath(g.carvedRings); ctx.lineWidth = 0.5; ctx.strokeStyle = "rgba(255,240,220,0.13)"; ctx.filter = blur(0.12); ctx.stroke(); ctx.filter = "none";
  ringsPath(g.carvedRings); ctx.lineWidth = 0.22; ctx.strokeStyle = rgba(rock.color, 0.9); ctx.stroke();
  if (band) { ringsPath(g.outerRings); ctx.lineWidth = 0.35; ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.filter = blur(0.12); ctx.stroke(); ctx.filter = "none"; }
  ctx.restore();
  ctx.restore();
  // sombra interna na caverna (paredes)
  if (g.carvedRings.length) {
    ctx.save();
    ctx.clip(g.carvedPath, "evenodd");
    ringsPath(g.carvedRings); ctx.lineWidth = 1.1; ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.filter = blur(0.32); ctx.stroke();
    ctx.filter = "none";
    ctx.restore();
    ringsPath(g.carvedRings); ctx.lineWidth = 0.1; ctx.strokeStyle = rock.edge || "#0d0c0b"; ctx.lineJoin = "round"; ctx.stroke();
  }
  if (band) { ringsPath(g.outerRings); ctx.lineWidth = 0.09; ctx.strokeStyle = rock.edge || "#0d0c0b"; ctx.stroke(); }
}

function drawWalls(ctx, L, s, opts, reg, blurPx) {
  const pieces = wallPieces(L).filter((p) => pieceVisible(p, reg));
  if (!pieces.length && !L.portals.length) return;
  const fe = !!opts.forExport;
  // sombra interna (AO) das construções
  for (const b of L.buildings) {
    if (!b.wall || b.wall === "none" || b.shadow === false) continue;
    const path = buildingPath(b);
    ctx.save();
    ctx.clip(path, "evenodd");
    ctx.lineWidth = 0.9; ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.filter = blurPx(0.22);
    ctx.stroke(path); ctx.filter = "none";
    ctx.restore();
  }
  // sombra externa (mapas com terreno: dá altura às construções)
  if (L.terrain.enabled) {
    for (const b of L.buildings) {
      if (!b.wall || b.wall === "none") continue;
      const path = buildingPath(b);
      ctx.save();
      ctx.beginPath(); ctx.rect(-5, -5, 1e4, 1e4); ctx.clip(); // sem clip efetivo
      ctx.translate(0.12, 0.16); ctx.lineWidth = 0.5; ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.filter = blurPx(0.14); ctx.stroke(path); ctx.filter = "none";
      ctx.restore();
    }
  }
  // paredes livres: sombra dos dois lados
  for (const p of pieces) if (p.free) {
    ctx.save(); ctx.translate(0.06, 0.08); ctx.lineJoin = "round"; ctx.lineWidth = p.half * 2 + 0.25; ctx.strokeStyle = "rgba(0,0,0,0.4)"; ctx.filter = blurPx(0.12);
    ctx.beginPath(); p.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); if (p.closed) ctx.closePath(); ctx.stroke(); ctx.filter = "none"; ctx.restore();
  }
  // contornos (por baixo) — as texturas cobrem os contornos onde paredes se encontram
  ctx.save(); ctx.lineJoin = "miter"; ctx.miterLimit = 3;
  for (const p of pieces) {
    const st = p.styleDef;
    ctx.fillStyle = st.outline; ctx.strokeStyle = st.outline; ctx.lineWidth = 0.08;
    ctx.fill(p.outline, "evenodd"); ctx.stroke(p.outline);
  }
  ctx.restore();
  // texturas orientadas
  for (const p of pieces) {
    const st = p.styleDef;
    const t = getTex(st.tex, s, fe);
    let pat = null;
    if (t) pat = ctx.createPattern(t.img, "repeat");
    for (const q of p.quads) {
      ctx.beginPath(); q.poly.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]))); ctx.closePath();
      if (pat) {
        const k = 1 / t.res;
        const thick = p.half * 2;
        const sy = thick / (t.h / t.res);
        const m = new DOMMatrix().translateSelf(q.a[0], q.a[1]).rotateSelf((q.ang * 180) / Math.PI).translateSelf(-q.u, -p.half).scaleSelf(k, k * sy);
        pat.setTransform(m);
        ctx.fillStyle = pat;
      } else ctx.fillStyle = st.color;
      ctx.fill();
    }
  }
  // portas e janelas
  for (const p of L.portals) {
    if (!boxesOverlap(boundsOf("portals", p), reg)) continue;
    if (opts.exclude && opts.exclude.has(p.id)) continue;
    const host = p.free ? null : findHostPiece(pieces.length ? wallPieces(L) : [], p);
    const st = host ? host.styleDef : wallStyle(p.wallStyle || "pedra");
    let wallPattern = null;
    const t = getTex(st.tex, s, fe);
    if (t) {
      wallPattern = ctx.createPattern(t.img, "repeat");
      const k = 1 / t.res, thick = (host?.half || st.thick / 2) * 2, sy = thick / (t.h / t.res);
      wallPattern.setTransform(new DOMMatrix().translateSelf(p.x, p.y).rotateSelf(p.angle || 0).translateSelf(0, -thick / 2).scaleSelf(k, k * sy));
    }
    drawPortal(ctx, p, { thick: host ? host.half * 2 : st.thick, wallColor: st.color, wallPattern, editor: !fe && opts.editor });
  }
}

function pieceVisible(p, reg) {
  for (const q of p.pts) if (q[0] > reg.x0 - 1 && q[0] < reg.x1 + 1 && q[1] > reg.y0 - 1 && q[1] < reg.y1 + 1) return true;
  // segmento atravessando a região
  for (let i = 0; i < p.pts.length - 1; i++) {
    const a = p.pts[i], b = p.pts[i + 1];
    const bx0 = Math.min(a[0], b[0]), bx1 = Math.max(a[0], b[0]), by0 = Math.min(a[1], b[1]), by1 = Math.max(a[1], b[1]);
    if (bx1 >= reg.x0 && bx0 <= reg.x1 && by1 >= reg.y0 && by0 <= reg.y1) return true;
  }
  return false;
}

function findHostPiece(pieces, p) {
  let best = null, bd = 0.3;
  const a = ((p.angle || 0) * Math.PI) / 180;
  for (const pc of pieces) {
    const n = pc.pts.length;
    // olha também as extremidades cortadas (a porta fica no vão)
    for (let i = 0; i < n - (pc.closed ? 0 : 1); i++) {
      const u = pc.pts[i], v = pc.pts[(i + 1) % n];
      const dx = v[0] - u[0], dy = v[1] - u[1], l = Math.hypot(dx, dy) || 1;
      const off = Math.abs(((p.x - u[0]) * dy - (p.y - u[1]) * dx) / l);
      if (off > bd) continue;
      if (Math.abs(Math.sin(a - Math.atan2(dy, dx))) > 0.3) continue;
      bd = off; best = pc;
    }
  }
  return best;
}

function drawLighting(ctx, L, region, s, W, H, cellT, opts) {
  const amb = L.ambient;
  const sc = getScratch2(W, H);
  const b = Math.max(0, Math.min(1, amb.brightness ?? 0.2));
  const base = hexToRgbArr(amb.color || "#1c2033");
  const mixc = base.map((v) => Math.round(v + (255 - v) * b));
  sc.fillStyle = `rgb(${mixc[0]},${mixc[1]},${mixc[2]})`;
  sc.fillRect(0, 0, W, H);
  cellT(sc);
  sc.globalCompositeOperation = "lighter";
  const reg = growBox(region, 0);
  for (const lt of L.lights) {
    if (lt.off) continue;
    const r = lt.radius || 4;
    if (lt.x + r < reg.x0 || lt.x - r > reg.x1 || lt.y + r < reg.y0 || lt.y - r > reg.y1) continue;
    const col = hexToRgbArr(lt.color || "#ffb060");
    const k = Math.max(0, Math.min(2, lt.intensity ?? 1));
    sc.save();
    if (lt.shadows !== false) sc.clip(lightPolygon(L, lt));
    const g = sc.createRadialGradient(lt.x, lt.y, 0, lt.x, lt.y, r);
    const c = (a) => `rgba(${col[0]},${col[1]},${col[2]},${Math.min(1, a * k)})`;
    g.addColorStop(0, c(1)); g.addColorStop(0.3, c(0.82)); g.addColorStop(0.65, c(0.38)); g.addColorStop(1, c(0));
    sc.fillStyle = g;
    sc.beginPath(); sc.arc(lt.x, lt.y, r, 0, Math.PI * 2); sc.fill();
    sc.restore();
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(scratch2, 0, 0, W, H, 0, 0, W, H);
  // brilho leve (bloom) perto das fontes de luz
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.18;
  ctx.drawImage(scratch2, 0, 0, W, H, 0, 0, W, H);
  ctx.restore();
}

export function hexToRgbArr(c) {
  const s = (c || "#000").replace("#", "");
  const n = parseInt(s.length === 3 ? s.split("").map((x) => x + x).join("") : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function drawLabel(ctx, lb, s, x0, y0) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const px = (lb.x - x0) * s, py = (lb.y - y0) * s;
  const size = Math.max(4, (lb.size || 0.8) * s);
  ctx.translate(px, py);
  if (lb.rot) ctx.rotate((lb.rot * Math.PI) / 180);
  ctx.font = `${lb.bold ? "700 " : ""}${lb.italic ? "italic " : ""}${size}px "${lb.font || "Cinzel"}", serif`;
  ctx.textAlign = lb.align || "center";
  ctx.textBaseline = "middle";
  const lines = String(lb.text || "").split("\n");
  const lh = size * 1.15;
  const oy = -((lines.length - 1) * lh) / 2;
  if (lb.shadow !== false) {
    ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = size * 0.15; ctx.shadowOffsetX = size * 0.04; ctx.shadowOffsetY = size * 0.06;
  }
  if ((lb.outlineWidth ?? 0.12) > 0) {
    ctx.lineJoin = "round";
    ctx.strokeStyle = lb.outline || "#1a1410";
    ctx.lineWidth = size * (lb.outlineWidth ?? 0.12);
    lines.forEach((t, i) => ctx.strokeText(t, 0, oy + i * lh));
    ctx.shadowColor = "transparent";
  }
  ctx.fillStyle = lb.color || "#f3e6c4";
  lines.forEach((t, i) => ctx.fillText(t, 0, oy + i * lh));
  ctx.restore();
}

export function drawGrid(ctx, doc, region, s, g) {
  const st = g || doc.grid;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const [r, gg, b] = hexToRgbArr(st.color || "#000000");
  ctx.strokeStyle = `rgba(${r},${gg},${b},${st.opacity ?? 0.28})`;
  ctx.lineWidth = Math.max(1, s * 0.012) * (st.width || 1);
  if (st.style === "dashed") ctx.setLineDash([s * 0.12, s * 0.08]);
  const xs = Math.max(0, Math.ceil(region.x0)), xe = Math.min(doc.width, Math.floor(region.x1));
  const ys = Math.max(0, Math.ceil(region.y0)), ye = Math.min(doc.height, Math.floor(region.y1));
  const top = (Math.max(0, region.y0) - region.y0) * s, bot = (Math.min(doc.height, region.y1) - region.y0) * s;
  const left = (Math.max(0, region.x0) - region.x0) * s, right = (Math.min(doc.width, region.x1) - region.x0) * s;
  if (st.style === "dots") {
    ctx.fillStyle = ctx.strokeStyle;
    const rr = Math.max(1, s * 0.03);
    for (let x = xs; x <= xe; x++) for (let y = ys; y <= ye; y++) { ctx.beginPath(); ctx.arc((x - region.x0) * s, (y - region.y0) * s, rr, 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.beginPath();
    for (let x = xs; x <= xe; x++) { const px = Math.round((x - region.x0) * s) + 0.5; ctx.moveTo(px, top); ctx.lineTo(px, bot); }
    for (let y = ys; y <= ye; y++) { const py = Math.round((y - region.y0) * s) + 0.5; ctx.moveTo(left, py); ctx.lineTo(right, py); }
    ctx.stroke();
  }
  ctx.restore();
}

export { PORTAL_KINDS };
