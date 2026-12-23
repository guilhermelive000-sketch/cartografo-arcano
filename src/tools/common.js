// Funções comuns às ferramentas.
import { store, level } from "../core/store.js";
import { union, difference, intersection, multiArea, bboxOfMulti, growBox, unionBox, rectRing, ellipseRing } from "../core/geom.js";
import { replaceCollection } from "../core/ops.js";
import { uid } from "../core/rng.js";

export function snapStep() { return store.settings.snapStep || 1; }

export function snap(p, { force = false, center = false, step = null } = {}) {
  if (!force && (!store.view.snap || p.alt)) return [p.x, p.y];
  const s = step || snapStep();
  if (center) return [Math.floor(p.x / s) * s + s / 2, Math.floor(p.y / s) * s + s / 2];
  return [Math.round(p.x / s) * s, Math.round(p.y / s) * s];
}
export const snapV = (v, s = snapStep()) => Math.round(v / s) * s;

export function clampToMap(x, y) {
  const d = store.doc;
  return [Math.max(0, Math.min(d.width, x)), Math.max(0, Math.min(d.height, y))];
}

// Contorno de pincel
export function drawBrush(ctx, view, x, y, r, color = "rgba(255,255,255,0.85)", erase = false) {
  const z = view.cam.zoom;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 2 / z; ctx.strokeStyle = "rgba(0,0,0,0.6)"; ctx.stroke();
  ctx.lineWidth = 1 / z; ctx.strokeStyle = erase ? "#ff8a7a" : color; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 1.5 / z, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
}

export function dashedRect(ctx, view, x0, y0, x1, y1, color = "#d6a84a") {
  const z = view.cam.zoom;
  ctx.save();
  ctx.setLineDash([5 / z, 4 / z]); ctx.lineWidth = 1.5 / z; ctx.strokeStyle = color;
  ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  ctx.restore();
}

export function polyPreview(ctx, view, pts, closed = false, color = "#d6a84a", fill = "rgba(214,168,74,0.15)") {
  if (!pts.length) return;
  const z = view.cam.zoom;
  ctx.save();
  ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  if (closed) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  ctx.lineWidth = 2 / z; ctx.strokeStyle = color; ctx.setLineDash([6 / z, 4 / z]); ctx.stroke(); ctx.setLineDash([]);
  for (const q of pts) { ctx.beginPath(); ctx.arc(q[0], q[1], 3.5 / z, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 1 / z; ctx.strokeStyle = "#000"; ctx.stroke(); }
  ctx.restore();
}

export function shapeToMulti(shape, a, b, pts) {
  if (shape === "poly") return pts.length >= 3 ? [[pts.map((p) => [p[0], p[1]])]] : null;
  const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
  if (x1 - x0 < 0.2 || y1 - y0 < 0.2) return null;
  if (shape === "ellipse") return [[ellipseRing((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, Math.max(24, Math.round((x1 - x0 + y1 - y0) * 4)))]];
  return [[rectRing(x0, y0, x1 - x0, y1 - y0)]];
}

// ---- Salas (ferramenta de construção) ----
export function addRoom(shape, { floor = "tabuas", wall = "pedra", merge = true, name = null, L = level(), id = null } = {}) {
  if (!shape || !shape.length) return null;
  let merged = shape;
  const out = [];
  let dirty = growBox(bboxOfMulti(shape), 1);
  for (const b of L.buildings) {
    const inter = intersection(b.poly, shape);
    const overlaps = inter.length && multiArea(inter) > 0.01;
    if (merge && overlaps && b.floor === floor && b.wall === wall) {
      merged = union(merged, b.poly);
      dirty = unionBox(dirty, growBox(bboxOfMulti(b.poly), 1));
      continue;
    }
    if (overlaps) {
      const d = difference(b.poly, shape);
      dirty = unionBox(dirty, growBox(bboxOfMulti(b.poly), 1));
      if (d.length && multiArea(d) > 0.05) out.push({ ...b, poly: d });
      continue;
    }
    out.push(b);
  }
  const nb = { id: id || uid("b"), poly: merged, floor, wall };
  if (name) nb.name = name;
  out.push(nb);
  replaceCollection("buildings", out, [dirty], L);
  return nb;
}

export function subtractRoom(shape, L = level()) {
  if (!shape) return;
  const out = [];
  let dirty = growBox(bboxOfMulti(shape), 1);
  let changed = false;
  for (const b of L.buildings) {
    const inter = intersection(b.poly, shape);
    if (inter.length && multiArea(inter) > 0.005) {
      changed = true;
      const d = difference(b.poly, shape);
      dirty = unionBox(dirty, growBox(bboxOfMulti(b.poly), 1));
      if (d.length && multiArea(d) > 0.05) out.push({ ...b, poly: d });
    } else out.push(b);
  }
  if (changed) replaceCollection("buildings", out, [dirty], L);
}

export const TOOL_HINTS = {};
export function setHint(text) { store.emit("hint", text); }
