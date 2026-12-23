// Ferramenta de seleção: clicar, caixa, mover, girar, escalar, editar pontos, copiar/colar.
import { store, level } from "../core/store.js";
import { removeEntities, updateEntity, addEntities, boundsOf, findEntity, replaceCollection } from "../core/ops.js";
import { distPointSeg, pointInMulti, pointInRing, boxesOverlap, bboxOfMulti, bboxOfPoints, unionBox, growBox } from "../core/geom.js";
import { objectHit, objectCorners, drawObject } from "../render/objects.js";
import { roofCorners, drawRoof } from "../render/roofs.js";
import { drawPath, pathPoints, PATH_STYLES } from "../render/paths.js";
import { wallPieces, wallStyle } from "../render/geometry.js";
import { ASSETS } from "../assets/index.js";
import { snap, snapV, dashedRect, setHint } from "./common.js";
import { uid } from "../core/rng.js";

const KIND_ORDER = ["notes", "labels", "lights", "objects", "roofs", "portals", "paths", "walls", "buildings", "patterns"];
export const KIND_NAMES = { notes: "Notas", labels: "Textos", lights: "Luzes", objects: "Objetos", roofs: "Telhados", portals: "Portas/janelas", paths: "Caminhos", walls: "Paredes", buildings: "Salas", patterns: "Padrões" };
const LIVE_KINDS = new Set(["objects", "lights", "labels", "notes", "roofs", "patterns", "paths"]);

export function selected() {
  const L = level();
  return store.selection.map((s) => ({ ...s, ent: L[s.kind]?.find((e) => e.id === s.id) })).filter((s) => s.ent);
}
export function setSelection(sel) {
  store.selection = sel;
  store.emit("selection", sel);
}

function layerOf(kind, e) {
  if (kind === "objects") return e.layer ?? ASSETS[e.asset]?.layer ?? 200;
  if (kind === "paths") return e.layer ?? PATH_STYLES[e.style]?.layer ?? 100;
  if (kind === "patterns") return e.layer ?? 100;
  return 0;
}

export function hitTest(x, y, { all = false } = {}) {
  const L = level();
  const f = store.view.selectFilter;
  const hits = [];
  const z = store.viewport?.cam.zoom || 40;
  const tol = Math.max(0.12, 6 / z);
  const ok = (k) => !f || f.has(k);
  if (ok("notes") && store.view.showNotes) for (const n of [...L.notes].reverse()) if (Math.hypot(n.x - x, n.y - 0.35 - y) < 0.4) hits.push({ kind: "notes", id: n.id });
  if (ok("labels")) for (const lb of [...L.labels].reverse()) { const b = boundsOf("labels", lb); const hw = (b.x1 - b.x0) / 2 * 0.7, hh = (b.y1 - b.y0) / 2 * 0.5; if (Math.abs(x - lb.x) < hw && Math.abs(y - lb.y) < hh) hits.push({ kind: "labels", id: lb.id }); }
  if (ok("lights") && store.view.showLights) for (const l of [...L.lights].reverse()) if (Math.hypot(l.x - x, l.y - y) < Math.max(0.3, 9 / z)) hits.push({ kind: "lights", id: l.id });
  if (ok("objects")) {
    const objs = L.objects.map((o, i) => ({ o, i })).filter(({ o }) => !store.view.hiddenLayers.has(layerOf("objects", o)));
    objs.sort((a, b) => layerOf("objects", b.o) - layerOf("objects", a.o) || b.i - a.i);
    for (const { o } of objs) if (objectHit(o, x, y)) hits.push({ kind: "objects", id: o.id });
  }
  if (ok("roofs") && store.view.roofs) for (const r of [...L.roofs].reverse()) if (!r.hidden && pointInRing([x, y], roofCorners(r))) hits.push({ kind: "roofs", id: r.id });
  if (ok("portals")) for (const p of [...L.portals].reverse()) {
    const a = ((p.angle || 0) * Math.PI) / 180, dx = x - p.x, dy = y - p.y;
    const along = dx * Math.cos(a) + dy * Math.sin(a), across = -dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(along) <= (p.width || 1) / 2 && Math.abs(across) < 0.32) hits.push({ kind: "portals", id: p.id });
  }
  if (ok("paths")) for (const p of [...L.paths].reverse()) {
    const pts = pathPoints(p), w = (p.width || PATH_STYLES[p.style]?.width || 1) / 2 + tol * 0.5;
    for (let i = 0; i < pts.length - 1; i++) if (distPointSeg([x, y], pts[i], pts[i + 1]).d < w) { hits.push({ kind: "paths", id: p.id }); break; }
  }
  if (ok("walls")) for (const w of [...L.walls].reverse()) {
    const n = w.points.length, m = w.closed ? n : n - 1, t = (w.thick || wallStyle(w.style).thick) / 2 + tol * 0.6;
    for (let i = 0; i < m; i++) if (distPointSeg([x, y], w.points[i], w.points[(i + 1) % n]).d < t) { hits.push({ kind: "walls", id: w.id }); break; }
  }
  if (ok("buildings")) for (const b of [...L.buildings].reverse()) {
    const t = (wallStyle(b.wall).thick) / 2 + tol * 0.6;
    let hit = false;
    for (const poly of b.poly) for (const ring of poly) for (let i = 0; i < ring.length && !hit; i++) if (distPointSeg([x, y], ring[i], ring[(i + 1) % ring.length]).d < t) hit = true;
    if (hit) hits.push({ kind: "buildings", id: b.id });
  }
  if (ok("patterns")) for (const p of [...L.patterns].reverse()) if (!store.view.hiddenLayers.has(p.layer ?? 100) && pointInMulti([x, y], p.poly)) hits.push({ kind: "patterns", id: p.id });
  return all ? hits : hits[0] || null;
}

function entBox(kind, e) {
  if (kind === "objects") return bboxOfPoints(objectCorners(e));
  if (kind === "roofs") return bboxOfPoints(roofCorners(e));
  if (kind === "buildings") return bboxOfMulti(e.poly);
  if (kind === "patterns") return bboxOfMulti(e.poly);
  if (kind === "walls" || kind === "paths") return bboxOfPoints(e.points);
  if (kind === "lights" || kind === "notes") return { x0: e.x - 0.3, y0: e.y - 0.3, x1: e.x + 0.3, y1: e.y + 0.3 };
  return boundsOf(kind, e);
}

// Desloca uma entidade (retorna patch)
function movedPatch(kind, e, dx, dy) {
  if ("x" in e && "y" in e && kind !== "roofs") return { x: e.x + dx, y: e.y + dy };
  if (kind === "roofs") return { x: e.x + dx, y: e.y + dy };
  if (kind === "walls" || kind === "paths") return { points: e.points.map((p) => [p[0] + dx, p[1] + dy]) };
  if (kind === "buildings" || kind === "patterns") return { poly: e.poly.map((poly) => poly.map((r) => r.map((p) => [p[0] + dx, p[1] + dy]))) };
  if (kind === "rooms") return { rect: [e.rect[0] + dx, e.rect[1] + dy, e.rect[2], e.rect[3]] };
  return {};
}
function centerOf(kind, e) {
  if ("x" in e && kind !== "roofs") return [e.x, e.y];
  const b = entBox(kind, e);
  return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
}
function rotatedPatch(kind, e, ang, cx, cy) {
  const c = Math.cos((ang * Math.PI) / 180), s = Math.sin((ang * Math.PI) / 180);
  const rp = (p) => [cx + (p[0] - cx) * c - (p[1] - cy) * s, cy + (p[0] - cx) * s + (p[1] - cy) * c];
  if (kind === "objects" || kind === "labels") { const [x, y] = rp([e.x, e.y]); return { x, y, rot: ((e.rot || 0) + ang + 360) % 360 }; }
  if (kind === "portals") { const [x, y] = rp([e.x, e.y]); return { x, y, angle: ((e.angle || 0) + ang + 360) % 360 }; }
  if (kind === "lights" || kind === "notes") { const [x, y] = rp([e.x, e.y]); return { x, y }; }
  if (kind === "roofs") { const [x, y] = rp([e.x + e.w / 2, e.y + e.h / 2]); return { x: x - e.w / 2, y: y - e.h / 2, rot: ((e.rot || 0) + ang + 360) % 360 }; }
  if (kind === "walls" || kind === "paths") return { points: e.points.map(rp) };
  if (kind === "buildings" || kind === "patterns") return { poly: e.poly.map((poly) => poly.map((r) => r.map(rp))) };
  return {};
}

export function deleteSelection() {
  const sel = selected();
  if (!sel.length) return;
  store.history.begin("Apagar");
  const byKind = {};
  for (const s of sel) (byKind[s.kind] ||= []).push(s.id);
  for (const [k, ids] of Object.entries(byKind)) removeEntities(k, ids);
  store.history.commit();
  setSelection([]);
}

let clipboard = null;
export function copySelection() {
  const sel = selected();
  if (!sel.length) return false;
  clipboard = sel.map((s) => ({ kind: s.kind, ent: JSON.parse(JSON.stringify(s.ent)) }));
  return true;
}
export function pasteClipboard(at = null) {
  if (!clipboard?.length) return;
  let box = null;
  for (const c of clipboard) { const b = entBox(c.kind, c.ent); box = box ? unionBox(box, b) : b; }
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  let dx = 1, dy = 1;
  if (at) { dx = snapV(at[0] - cx, store.view.snap ? (store.settings.snapStep || 1) : 0.01); dy = snapV(at[1] - cy, store.view.snap ? (store.settings.snapStep || 1) : 0.01); }
  const newSel = [];
  store.history.begin("Colar");
  const byKind = {};
  for (const c of clipboard) {
    const e = { ...JSON.parse(JSON.stringify(c.ent)), ...movedPatch(c.kind, c.ent, dx, dy), id: uid(c.kind[0]) };
    (byKind[c.kind] ||= []).push(e);
    newSel.push({ kind: c.kind, id: e.id });
  }
  for (const [k, ents] of Object.entries(byKind)) {
    if (k === "buildings") replaceCollection("buildings", level().buildings.concat(ents), ents.map((e) => growBox(bboxOfMulti(e.poly), 1)));
    else addEntities(k, ents);
  }
  store.history.commit();
  setSelection(newSel);
}
export function duplicateSelection() { if (copySelection()) pasteClipboard(null); }

export function rotateSelection(ang) {
  const sel = selected();
  if (!sel.length) return;
  let box = null;
  for (const s of sel) { const b = entBox(s.kind, s.ent); box = box ? unionBox(box, b) : b; }
  const single = sel.length === 1;
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  store.history.begin("Girar");
  for (const s of sel) {
    const [ex, ey] = single ? centerOf(s.kind, s.ent) : [cx, cy];
    updateEntity(s.kind, s.ent, rotatedPatch(s.kind, s.ent, ang, ex, ey));
  }
  store.history.commit();
}

export const selectTool = {
  id: "select", name: "Seleção", icon: "select", key: "X",
  cursor: "default",
  hint: "Clique para selecionar • arraste para mover • caixa: arraste no vazio • Shift: somar • Del: apagar • Ctrl+D: duplicar • R: girar 90°",
  drag: null,
  activate() { setHint(this.hint); },
  deactivate() { this.drag = null; },

  onDown(p, e) {
    if (p.button === 2) { setSelection([]); return; }
    const sel = selected();
    // alças (rotação/escala/vértices)
    const handle = this.handleAt(p, sel);
    if (handle) { this.beginHandle(handle, p, sel); return; }
    const hit = hitTest(p.x, p.y);
    if (hit) {
      const isSel = store.selection.some((s) => s.kind === hit.kind && s.id === hit.id);
      if (p.shift) {
        setSelection(isSel ? store.selection.filter((s) => !(s.kind === hit.kind && s.id === hit.id)) : [...store.selection, hit]);
        return;
      }
      if (!isSel) setSelection([hit]);
      this.beginMove(p);
    } else {
      if (!p.shift) setSelection([]);
      this.drag = { type: "box", x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    }
  },

  beginMove(p) {
    const sel = selected();
    const items = sel.map((s) => ({ kind: s.kind, ent: s.ent, orig: JSON.parse(JSON.stringify(s.ent)) }));
    const live = new Set(items.filter((i) => LIVE_KINDS.has(i.kind)).map((i) => i.ent.id));
    const rects = items.map((i) => growBox(boundsOf(i.kind, i.ent), 0.5));
    // âncora: posição de referência para encaixe
    const a = items[0];
    const anchor = a ? centerOf(a.kind, a.ent) : [p.x, p.y];
    this.drag = { type: "move", sx: p.x, sy: p.y, items, live, moved: false, anchor, lastRect: rects.reduce((acc, r) => (acc ? unionBox(acc, r) : r), null) };
  },

  onMove(p, e, down) {
    const d = this.drag;
    if (!d) { this.hover = hitTest(p.x, p.y); store.viewport.canvas.style.cursor = this.handleAt(p, selected()) ? "pointer" : this.hover ? "move" : "default"; return; }
    if (d.type === "box") { d.x1 = p.x; d.y1 = p.y; return; }
    if (d.type === "move") {
      let dx = p.x - d.sx, dy = p.y - d.sy;
      if (!d.moved && Math.hypot(dx, dy) * store.viewport.cam.zoom < 4) return;
      if (!d.moved) { d.moved = true; store.viewport.setExclude(d.live, [d.lastRect]); }
      if (store.view.snap && !p.alt) {
        const st = store.settings.snapStep || 1;
        const k = d.items[0]?.kind;
        // objetos/luzes encaixam no centro da célula ou nos vértices conforme a posição original
        const ax = d.anchor[0] + dx, ay = d.anchor[1] + dy;
        const half = k === "objects" || k === "lights" || k === "notes";
        const fx = half ? Math.round(ax / (st / 2)) * (st / 2) : Math.round(ax / st) * st;
        const fy = half ? Math.round(ay / (st / 2)) * (st / 2) : Math.round(ay / st) * st;
        dx = fx - d.anchor[0]; dy = fy - d.anchor[1];
      }
      let rect = null;
      for (const it of d.items) {
        Object.assign(it.ent, JSON.parse(JSON.stringify(movedPatch(it.kind, it.orig, dx, dy))));
        const r = growBox(boundsOf(it.kind, it.ent), 0.5);
        rect = rect ? unionBox(rect, r) : r;
      }
      // tipos não "ao vivo" (salas, paredes, portas) precisam redesenhar o cache
      if (d.items.some((it) => !LIVE_KINDS.has(it.kind))) {
        store.emit("doc-change", { levelId: level().id, rects: [d.lastRect, rect], kinds: [...new Set(d.items.map((i) => i.kind))] });
      }
      d.lastRect = rect;
      d.dx = dx; d.dy = dy;
      return;
    }
    if (d.type === "rotate" || d.type === "scale" || d.type === "vertex") this.moveHandle(p);
  },

  onUp(p) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.type === "box") {
      const box = { x0: Math.min(d.x0, d.x1), y0: Math.min(d.y0, d.y1), x1: Math.max(d.x0, d.x1), y1: Math.max(d.y0, d.y1) };
      if (box.x1 - box.x0 < 0.05 && box.y1 - box.y0 < 0.05) return;
      const L = level(), f = store.view.selectFilter;
      const sel = p.shift ? [...store.selection] : [];
      for (const k of KIND_ORDER) {
        if (f && !f.has(k)) continue;
        if (k === "roofs" && !store.view.roofs) continue;
        if (k === "lights" && !store.view.showLights) continue;
        for (const e of L[k]) {
          const b = entBox(k, e);
          const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
          if (cx >= box.x0 && cx <= box.x1 && cy >= box.y0 && cy <= box.y1 && !sel.some((s) => s.id === e.id)) sel.push({ kind: k, id: e.id });
        }
      }
      setSelection(sel);
      return;
    }
    if (d.type === "move" || d.type === "rotate" || d.type === "scale" || d.type === "vertex") this.commitItems(d);
  },

  commitItems(d) {
    if (d.type === "move" && !d.moved) return;
    const finals = d.items.map((it) => ({ kind: it.kind, ent: it.ent, final: JSON.parse(JSON.stringify(it.ent)) }));
    // restaura e aplica via histórico
    for (const it of d.items) { for (const k of Object.keys(it.ent)) if (!(k in it.orig)) delete it.ent[k]; Object.assign(it.ent, JSON.parse(JSON.stringify(it.orig))); }
    store.viewport.setExclude(null, [d.lastRect || null].filter(Boolean));
    store.history.begin(d.type === "move" ? "Mover" : d.type === "rotate" ? "Girar" : d.type === "scale" ? "Redimensionar" : "Editar pontos");
    for (const f of finals) {
      const patch = {};
      for (const k of Object.keys(f.final)) if (JSON.stringify(f.final[k]) !== JSON.stringify(d.items.find((i) => i.ent === f.ent).orig[k])) patch[k] = f.final[k];
      if (Object.keys(patch).length) updateEntity(f.kind, f.ent, patch);
    }
    store.history.commit();
    store.emit("selection", store.selection);
  },

  // ---- alças ----
  handleAt(p, sel) {
    if (sel.length !== 1) return null;
    const { kind, ent } = sel[0];
    const z = store.viewport.cam.zoom, r = 8 / z;
    if (kind === "walls" || kind === "paths") {
      for (let i = 0; i < ent.points.length; i++) if (Math.hypot(ent.points[i][0] - p.x, ent.points[i][1] - p.y) < r) return { type: "vertex", i };
      return null;
    }
    if (kind === "patterns" && ent.poly.length === 1 && ent.poly[0].length === 1) {
      const ring = ent.poly[0][0];
      if (ring.length <= 64) for (let i = 0; i < ring.length; i++) if (Math.hypot(ring[i][0] - p.x, ring[i][1] - p.y) < r) return { type: "vertex", i, ring: true };
    }
    const corners = kind === "objects" ? objectCorners(ent) : kind === "roofs" ? roofCorners(ent) : null;
    if (!corners) return null;
    const top = [(corners[0][0] + corners[1][0]) / 2, (corners[0][1] + corners[1][1]) / 2];
    const c = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2];
    const dir = [top[0] - c[0], top[1] - c[1]], dl = Math.hypot(...dir) || 1;
    const rot = [top[0] + (dir[0] / dl) * (22 / z), top[1] + (dir[1] / dl) * (22 / z)];
    if (Math.hypot(rot[0] - p.x, rot[1] - p.y) < r) return { type: "rotate", center: c };
    if (Math.hypot(corners[2][0] - p.x, corners[2][1] - p.y) < r) return { type: "scale", center: c, corner: corners[2] };
    return null;
  },
  beginHandle(h, p, sel) {
    const { kind, ent } = sel[0];
    const items = [{ kind, ent, orig: JSON.parse(JSON.stringify(ent)) }];
    const live = new Set(LIVE_KINDS.has(kind) ? [ent.id] : []);
    const rect = growBox(boundsOf(kind, ent), 0.5);
    store.viewport.setExclude(live, [rect]);
    this.drag = { type: h.type, h, items, live, sx: p.x, sy: p.y, lastRect: rect, startAng: Math.atan2(p.y - (h.center?.[1] ?? 0), p.x - (h.center?.[0] ?? 0)) };
  },
  moveHandle(p) {
    const d = this.drag, it = d.items[0], e = it.ent, o = it.orig;
    if (d.type === "rotate") {
      let ang = ((Math.atan2(p.y - d.h.center[1], p.x - d.h.center[0]) - d.startAng) * 180) / Math.PI;
      const stepA = p.shift ? 1 : store.view.snap ? 15 : 1;
      ang = Math.round(ang / stepA) * stepA;
      if (it.kind === "objects") e.rot = (((o.rot || 0) + ang) % 360 + 360) % 360;
      else { Object.assign(e, rotatedPatch("roofs", o, ang, d.h.center[0], d.h.center[1])); }
    } else if (d.type === "scale") {
      const d0 = Math.hypot(d.h.corner[0] - d.h.center[0], d.h.corner[1] - d.h.center[1]);
      const d1 = Math.hypot(p.x - d.h.center[0], p.y - d.h.center[1]);
      const k = Math.max(0.1, d1 / (d0 || 1));
      if (it.kind === "objects") e.scale = Math.round(Math.max(0.1, Math.min(8, (o.scale || 1) * k)) * 100) / 100;
      else if (it.kind === "roofs") {
        const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
        const w = Math.max(1, store.view.snap && !p.alt ? snapV(o.w * k, 0.5) : o.w * k), hh = Math.max(1, store.view.snap && !p.alt ? snapV(o.h * k, 0.5) : o.h * k);
        Object.assign(e, { x: cx - w / 2, y: cy - hh / 2, w, h: hh });
      }
    } else if (d.type === "vertex") {
      const [x, y] = snap(p);
      if (d.h.ring) { const ring = e.poly[0][0].map((q) => [q[0], q[1]]); ring[d.h.i] = [x, y]; e.poly = [[ring]]; }
      else { const pts = e.points.map((q) => [q[0], q[1]]); pts[d.h.i] = [x, y]; e.points = pts; }
      if (!LIVE_KINDS.has(it.kind)) store.emit("doc-change", { levelId: level().id, rects: [d.lastRect, growBox(boundsOf(it.kind, e), 0.5)], kinds: [it.kind] });
    }
    d.lastRect = unionBox(d.lastRect, growBox(boundsOf(it.kind, e), 0.5));
  },

  onDblClick(p) {
    const hit = hitTest(p.x, p.y);
    if (!hit) return;
    if (hit.kind === "labels" || hit.kind === "notes") store.emit("edit-entity", hit);
    else if (hit.kind === "walls" || hit.kind === "paths") {
      // insere vértice no segmento mais próximo
      const e = findEntity(hit.kind, hit.id);
      let best = -1, bd = 1e9;
      for (let i = 0; i < e.points.length - 1; i++) { const r = distPointSeg([p.x, p.y], e.points[i], e.points[i + 1]); if (r.d < bd) { bd = r.d; best = i; } }
      if (best >= 0) { const pts = e.points.map((q) => [q[0], q[1]]); pts.splice(best + 1, 0, snap(p)); updateEntity(hit.kind, e, { points: pts }); }
    }
  },

  onKey(e) {
    const k = e.key.toLowerCase();
    if (k === "r" && !e.ctrlKey) { rotateSelection(e.shiftKey ? -90 : 90); return true; }
    if (["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k) && store.selection.length) {
      const st = e.shiftKey ? 1 : 0.25;
      const dx = k === "arrowleft" ? -st : k === "arrowright" ? st : 0, dy = k === "arrowup" ? -st : k === "arrowdown" ? st : 0;
      store.history.begin("Mover");
      for (const s of selected()) updateEntity(s.kind, s.ent, movedPatch(s.kind, s.ent, dx, dy));
      store.history.commit();
      store.emit("selection", store.selection);
      return true;
    }
    return false;
  },

  drawOverlay(ctx, view) {
    const z = view.cam.zoom;
    const d = this.drag;
    // entidades ao vivo (arrastando)
    if (d && d.items && (d.moved || d.type !== "move")) {
      const s = z * view.dpr;
      for (const it of d.items) {
        if (!LIVE_KINDS.has(it.kind)) continue;
        if (it.kind === "objects") { drawObject(ctx, it.ent, s, { shadowPass: true }); drawObject(ctx, it.ent, s); }
        else if (it.kind === "roofs") drawRoof(ctx, it.ent, s, {});
        else if (it.kind === "paths") drawPath(ctx, it.ent, s, {});
        else if (it.kind === "labels") { ctx.save(); view.drawLiveLabels(ctx, [it.ent]); ctx.restore(); view.applyWorld(ctx); }
      }
    }
    if (d?.type === "box") dashedRect(ctx, view, d.x0, d.y0, d.x1, d.y1);
    // contornos da seleção
    const sel = selected();
    ctx.lineWidth = 1.6 / z;
    for (const s of sel) drawSelOutline(ctx, view, s.kind, s.ent, sel.length === 1);
    if (!d && this.hover && !store.selection.some((s) => s.id === this.hover.id)) {
      const e = findEntity(this.hover.kind, this.hover.id);
      if (e) { ctx.globalAlpha = 0.5; drawSelOutline(ctx, view, this.hover.kind, e, false, "#ffffff"); ctx.globalAlpha = 1; }
    }
  },
};

export function drawSelOutline(ctx, view, kind, e, handles, color = "#e9b949") {
  const z = view.cam.zoom;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = 1.6 / z; ctx.setLineDash([5 / z, 3 / z]);
  const poly = (pts, close = true) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); if (close) ctx.closePath(); ctx.stroke(); };
  const handle = (x, y, round = false) => { ctx.save(); ctx.setLineDash([]); ctx.beginPath(); if (round) ctx.arc(x, y, 5 / z, 0, Math.PI * 2); else ctx.rect(x - 4 / z, y - 4 / z, 8 / z, 8 / z); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#000"; ctx.lineWidth = 1 / z; ctx.stroke(); ctx.restore(); };
  if (kind === "objects" || kind === "roofs") {
    const c = kind === "objects" ? objectCorners(e) : roofCorners(e);
    poly(c);
    if (handles) {
      const top = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2], cen = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2];
      const dir = [top[0] - cen[0], top[1] - cen[1]], dl = Math.hypot(...dir) || 1;
      const rot = [top[0] + (dir[0] / dl) * (22 / z), top[1] + (dir[1] / dl) * (22 / z)];
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(rot[0], rot[1]); ctx.stroke();
      handle(rot[0], rot[1], true); handle(c[2][0], c[2][1]);
    }
  } else if (kind === "walls" || kind === "paths") {
    poly(kind === "paths" ? pathPoints(e) : e.points, !!e.closed);
    if (handles) for (const q of e.points) handle(q[0], q[1]);
  } else if (kind === "buildings" || kind === "patterns") {
    for (const p of e.poly) for (const r of p) poly(r);
    if (handles && kind === "patterns" && e.poly.length === 1 && e.poly[0].length === 1 && e.poly[0][0].length <= 64) for (const q of e.poly[0][0]) handle(q[0], q[1]);
  } else if (kind === "portals") {
    const a = ((e.angle || 0) * Math.PI) / 180, w = (e.width || 1) / 2;
    const ux = Math.cos(a), uy = Math.sin(a), vx = -uy * 0.32, vy = ux * 0.32;
    poly([[e.x - ux * w + vx, e.y - uy * w + vy], [e.x + ux * w + vx, e.y + uy * w + vy], [e.x + ux * w - vx, e.y + uy * w - vy], [e.x - ux * w - vx, e.y - uy * w - vy]]);
  } else if (kind === "lights") {
    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius || 4, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.beginPath(); ctx.arc(e.x, e.y, 0.3, 0, Math.PI * 2); ctx.stroke();
  } else {
    const b = boundsOf(kind, e);
    const isLabel = kind === "labels";
    const hw = isLabel ? (b.x1 - b.x0) / 2 * 0.7 : (b.x1 - b.x0) / 2, hh = isLabel ? (b.y1 - b.y0) / 2 * 0.5 : (b.y1 - b.y0) / 2;
    ctx.strokeRect(e.x - hw, e.y - hh, hw * 2, hh * 2);
  }
  ctx.restore();
}
