// Executor de operações (usado pela IA e pelos geradores). Tudo vira UM passo de desfazer.
import { store, level } from "../core/store.js";
import { addEntity, addEntities, removeEntities, replaceCollection, setLevelProp, pushMaskStroke, pushCustom, notify } from "../core/ops.js";
import { ensureMask, createLevel, MAP_KINDS } from "../core/doc.js";
import { MASK_RES } from "../core/mask.js";
import { uid, RNG } from "../core/rng.js";
import { rectRing, ellipseRing, union, difference, sharedEdges, bboxOfMulti, pointInMulti, multiArea, intersection, growBox, distPointSeg, samplePolyline } from "../core/geom.js";
import { addRoom, subtractRoom } from "../tools/common.js";
import { ASSETS } from "../assets/index.js";
import { TEX, WALL_STYLES, ROOF_STYLES, ROCK_STYLES } from "../texgen/index.js";
import { PORTAL_KINDS } from "../render/portals.js";
import { PATH_STYLES } from "../render/paths.js";
import { WATER_STYLES } from "../render/water.js";
import { LIGHT_PRESETS } from "../tools/place.js";
import { wallStyle } from "../render/geometry.js";

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const r2 = (v) => Math.round(v * 100) / 100;

function fuzzy(name, dict, filter = () => true) {
  if (!name) return null;
  if (dict[name] && filter(dict[name])) return name;
  const n = norm(name);
  const entries = Object.entries(dict).filter(([, v]) => filter(v));
  for (const [id, v] of entries) if (norm(id) === n || norm(v.name) === n) return id;
  for (const [id, v] of entries) if (norm(id).includes(n) || n.includes(norm(id)) || norm(v.name).includes(n)) return id;
  const words = n.split("_").filter((w) => w.length > 2);
  for (const [id, v] of entries) if (words.some((w) => norm(id).includes(w) || norm(v.name).includes(w))) return id;
  return null;
}
export const resolveAsset = (n) => fuzzy(n, ASSETS);
export const resolveTex = (n, kinds = ["floor", "terrain", "pattern", "rock"]) => fuzzy(n, TEX, (t) => kinds.includes(t.kind));
export const resolveWall = (n) => (n === "none" ? "none" : fuzzy(n, WALL_STYLES) || "pedra");
const resolvePortal = (n) => fuzzy(n, PORTAL_KINDS) || "porta";
const resolvePath = (n) => fuzzy(n, PATH_STYLES) || "estrada_terra";
const resolveWater = (n) => fuzzy(n, WATER_STYLES) || "lago";
const resolveRoof = (n) => fuzzy(n, ROOF_STYLES) || "telha";

// ---------- formas ----------
export function shapeRing(sh) {
  if (!sh) return null;
  if (sh.rect) { const [x, y, w, h] = sh.rect.map(num); return rectRing(x, y, w, h); }
  if (sh.circle) { const [x, y, r] = sh.circle.map(num); return ellipseRing(x, y, r, r, 40); }
  if (sh.ellipse) { const [x, y, rx, ry] = sh.ellipse.map(num); return ellipseRing(x, y, rx, ry, 48); }
  if (sh.polygon) return sh.polygon.map((p) => [num(p[0]), num(p[1])]);
  return null;
}
function paintShapeMask(mask, sh, { mode = "add", soft = 0 } = {}) {
  let rect = null;
  const merge = (r) => { if (r) rect = rect ? { x0: Math.min(rect.x0, r.x0), y0: Math.min(rect.y0, r.y0), x1: Math.max(rect.x1, r.x1), y1: Math.max(rect.y1, r.y1) } : r; };
  if (sh.line) {
    const pts = sh.line.map((p) => [num(p[0]), num(p[1])]);
    const w = num(sh.width, 2);
    for (const s of samplePolyline(pts, Math.max(0.1, w * 0.2), false)) merge(mask.paint(s.p[0] * MASK_RES, s.p[1] * MASK_RES, (w / 2) * MASK_RES, { hardness: soft ? 0.3 : 0.8, mode: mode === "sub" ? "sub" : "add" }));
  } else if (sh.circle && soft) {
    const [x, y, r] = sh.circle.map(num);
    merge(mask.paint(x * MASK_RES, y * MASK_RES, r * MASK_RES, { hardness: 0.45, mode: mode === "sub" ? "sub" : "add" }));
  } else {
    const ring = shapeRing(sh);
    if (!ring) return null;
    merge(mask.fillPolygon(ring.map((p) => [p[0] * MASK_RES, p[1] * MASK_RES]), mode === "sub" ? 0 : 255, mode === "sub" ? "min" : "max"));
    if (soft && rect) mask.blurRect(rect, 2);
  }
  return rect;
}

// ---------- salas ----------
function roomInfo(L, id) {
  if (!id) return null;
  const r = L.rooms.find((x) => x.id === id || norm(x.name) === norm(id) || x.bid === id);
  if (!r) return null;
  const b = L.buildings.find((x) => x.id === r.bid);
  return { ...r, b };
}
function roomBox(info) {
  if (info?.b) return bboxOfMulti(info.b.poly);
  if (info?.rect) return { x0: info.rect[0], y0: info.rect[1], x1: info.rect[0] + info.rect[2], y1: info.rect[1] + info.rect[3] };
  return null;
}
function areaBox(L, op, doc) {
  if (op.room) { const info = roomInfo(L, op.room); const b = roomBox(info); if (b) return { box: b, poly: info.b?.poly || null, wall: info.b ? wallStyle(info.b.wall).thick : 0 }; }
  const a = op.area || op.rect;
  if (Array.isArray(a)) return { box: { x0: num(a[0]), y0: num(a[1]), x1: num(a[0]) + num(a[2]), y1: num(a[1]) + num(a[3]) }, poly: null, wall: 0 };
  if (a && typeof a === "object" && "x" in a) return { box: { x0: num(a.x), y0: num(a.y), x1: num(a.x) + num(a.w ?? a.width), y1: num(a.y) + num(a.h ?? a.height) }, poly: null, wall: 0 };
  return { box: { x0: 0, y0: 0, x1: doc.width, y1: doc.height }, poly: null, wall: 0 };
}

// ---------- colocação de objetos sem sobreposição ----------
class Placer {
  constructor(L) {
    this.occ = L.objects.map((o) => ({ x: o.x, y: o.y, r: objRadius(o.asset, o.scale) * 0.85, layer: o.layer ?? ASSETS[o.asset]?.layer ?? 200 }));
  }
  free(x, y, r, layer = 200) {
    for (const o of this.occ) { if ((layer >= 700) !== (o.layer >= 700)) continue; if (layer <= 100 || o.layer <= 100) continue; if (Math.hypot(o.x - x, o.y - y) < (o.r + r) * 0.92) return false; }
    return true;
  }
  add(x, y, r, layer = 200) { this.occ.push({ x, y, r, layer }); }
}
const objRadius = (id, sc = 1) => { const a = ASSETS[id]; if (!a) return 0.5; return (Math.min(a.size[0], a.size[1]) * 0.5 + Math.max(a.size[0], a.size[1]) * 0.5) * 0.5 * (sc || 1); };

export class Executor {
  constructor({ doc = store.doc, L = level(), seed = Date.now() } = {}) {
    this.doc = doc; this.L = L;
    this.rng = new RNG(seed);
    this.warnings = [];
    this.count = 0;
    this.created = { objects: [], lights: [], rooms: [] };
    this.placer = new Placer(L);
    this.newObjects = [];
    this.newLights = [];
    this.newLabels = [];
    this.newNotes = [];
    this.newPortals = [];
  }
  warn(m) { this.warnings.push(m); }
  clampX(x) { return Math.max(0, Math.min(this.doc.width, x)); }
  clampY(y) { return Math.max(0, Math.min(this.doc.height, y)); }

  run(ops, label = "IA: alterações no mapa") {
    if (!Array.isArray(ops)) ops = [];
    store.history.begin(label);
    try {
      for (const op of ops) {
        try { this.apply(op); this.count++; }
        catch (e) { console.error("[executor]", op, e); this.warn(`Operação "${op?.op}" falhou: ${e.message}`); }
      }
      this.flush();
    } finally { store.history.commit(); }
    notify(this.L.id, "all", null);
    return { applied: this.count, warnings: this.warnings };
  }

  flush() {
    if (this.newObjects.length) addEntities("objects", this.newObjects, this.L);
    if (this.newLights.length) addEntities("lights", this.newLights, this.L);
    if (this.newLabels.length) addEntities("labels", this.newLabels, this.L);
    if (this.newNotes.length) addEntities("notes", this.newNotes, this.L);
    if (this.newPortals.length) addEntities("portals", this.newPortals, this.L);
    this.newObjects = []; this.newLights = []; this.newLabels = []; this.newNotes = []; this.newPortals = [];
  }

  apply(op) {
    const t = String(op?.op || "").toLowerCase();
    const fn = this["op_" + t];
    if (!fn) { this.warn(`Operação desconhecida: ${op?.op}`); return; }
    fn.call(this, op);
  }

  // ===== mapa =====
  op_map(op) {
    const L = this.L, doc = this.doc;
    const kind = MAP_KINDS[op.kind] ? op.kind : L.kind || "masmorra";
    const w = Math.round(Math.max(8, Math.min(120, num(op.width, doc.width)))), h = Math.round(Math.max(8, Math.min(120, num(op.height, doc.height))));
    if (w !== doc.width || h !== doc.height) {
      const oldW = doc.width, oldH = doc.height;
      pushCustom({ label: "Tamanho do mapa", undo: () => { doc.width = oldW; doc.height = oldH; }, redo: () => { doc.width = w; doc.height = h; }, L });
      // máscaras recriadas no tamanho novo (mapa gerado do zero)
    }
    this.op_clear({ keepMasks: false });
    const fresh = createLevel(doc, { name: L.name, kind });
    const props = ["kind", "background", "terrain", "cave", "water", "ambient"];
    const before = Object.fromEntries(props.map((k) => [k, L[k]]));
    const after = Object.fromEntries(props.map((k) => [k, fresh[k]]));
    if (op.base) { const b = resolveTex(op.base); if (b) after.terrain.layers[0].tex = b; }
    if (op.ambient != null) after.ambient.brightness = Math.max(0, Math.min(1, num(op.ambient, 0.3)));
    if (op.ambientColor) after.ambient.color = op.ambientColor;
    if (op.lighting === false) after.ambient.enabled = false;
    if (op.background) after.background = op.background;
    pushCustom({ label: "Novo andar", undo: () => Object.assign(L, before), redo: () => Object.assign(L, after), L });
    if (op.name) { const old = doc.name; pushCustom({ label: "Nome", undo: () => (doc.name = old), redo: () => (doc.name = op.name), L }); }
    this.placer = new Placer(L);
  }
  op_clear(op = {}) {
    const L = this.L;
    for (const c of ["buildings", "walls", "portals", "patterns", "paths", "objects", "lights", "roofs", "labels", "notes", "rooms"]) if (L[c].length) replaceCollection(c, [], "all", L);
    const masks = [];
    for (const ly of L.terrain.layers) if (ly.mask) { ly.mask.beginStroke(); ly.mask.fill(0); masks.push(ly.mask.endStroke()); }
    for (const m of [L.cave.dug, L.cave.open, L.water.mask]) if (m) { m.beginStroke(); m.fill(0); masks.push(m.endStroke()); }
    if (masks.length) pushMaskStroke("Limpar", masks, null, L);
    this.placer = new Placer(L);
  }
  op_ambient(op) {
    const L = this.L;
    const a = { ...L.ambient };
    if (op.enabled != null) a.enabled = !!op.enabled;
    if (op.brightness != null) a.brightness = Math.max(0, Math.min(1, num(op.brightness)));
    if (op.color) a.color = op.color;
    setLevelProp(["ambient"], a, L);
  }

  // ===== salas =====
  op_room(op) {
    const L = this.L;
    let shape;
    if (op.points?.length >= 3) shape = [[op.points.map((p) => [this.clampX(r2(num(p[0]))), this.clampY(r2(num(p[1])))])]];
    else {
      let x = Math.round(num(op.x) * 2) / 2, y = Math.round(num(op.y) * 2) / 2, w = Math.max(1, Math.round(num(op.w ?? op.width, 4) * 2) / 2), hh = Math.max(1, Math.round(num(op.h ?? op.height, 4) * 2) / 2);
      x = Math.max(0, Math.min(this.doc.width - 1, x)); y = Math.max(0, Math.min(this.doc.height - 1, y));
      w = Math.min(w, this.doc.width - x); hh = Math.min(hh, this.doc.height - y);
      shape = op.shape === "ellipse" || op.shape === "circle" ? [[ellipseRing(x + w / 2, y + hh / 2, w / 2, hh / 2, Math.max(24, Math.round((w + hh) * 4)))]] : [[rectRing(x, y, w, hh)]];
    }
    const floor = op.floor === "none" ? "none" : resolveTex(op.floor || "tabuas") || "tabuas";
    const wall = resolveWall(op.wall || "pedra");
    const b = addRoom(shape, { floor, wall, merge: !!op.merge, L, name: op.name || null });
    if (!b) return;
    const sym = op.id ? String(op.id) : norm(op.name || "") || b.id;
    const bb = bboxOfMulti(b.poly);
    const entry = { id: sym, name: op.name || sym, bid: b.id, rect: [bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0] };
    const rooms = L.rooms.filter((r) => r.id !== sym);
    // salas cujo prédio foi recortado continuam apontando para o mesmo id (o addRoom mantém ids)
    rooms.push(entry);
    replaceCollection("rooms", rooms, [], L);
    this.created.rooms.push(sym);
  }
  op_set_room(op) {
    const L = this.L, info = roomInfo(L, op.room);
    if (!info?.b) { this.warn(`Sala não encontrada: ${op.room}`); return; }
    const b = info.b;
    const patch = {};
    if (op.floor) patch.floor = resolveTex(op.floor) || b.floor;
    if (op.wall) patch.wall = resolveWall(op.wall);
    const nb = { ...b, ...patch };
    replaceCollection("buildings", L.buildings.map((x) => (x === b ? nb : x)), [growBox(bboxOfMulti(b.poly), 1)], L);
    if (op.name) replaceCollection("rooms", L.rooms.map((r) => (r.id === info.id ? { ...r, name: op.name } : r)), [], L);
  }
  op_remove_room(op) {
    const L = this.L, info = roomInfo(L, op.room);
    if (!info?.b) return;
    subtractRoom(info.b.poly, L);
    replaceCollection("rooms", L.rooms.filter((r) => r.id !== info.id), [], L);
  }

  // corredor em L (ou por pontos) entre duas salas
  op_corridor(op) {
    const L = this.L;
    const w = Math.max(1, Math.round(num(op.width, 1)));
    let pts = op.points?.length >= 2 ? op.points.map((p) => [num(p[0]), num(p[1])]) : null;
    const A = roomInfo(L, op.from), B = roomInfo(L, op.to);
    if (!pts) {
      if (!A || !B) { this.warn(`Corredor: salas não encontradas (${op.from} → ${op.to})`); return; }
      const a = roomBox(A), b = roomBox(B);
      const ca = [Math.floor((a.x0 + a.x1) / 2) + 0.5 * (w % 2), Math.floor((a.y0 + a.y1) / 2) + 0.5 * (w % 2)];
      const cb = [Math.floor((b.x0 + b.x1) / 2) + 0.5 * (w % 2), Math.floor((b.y0 + b.y1) / 2) + 0.5 * (w % 2)];
      // tenta corredor reto se as salas se alinham
      const ovx = [Math.max(a.x0, b.x0) + 0.5, Math.min(a.x1, b.x1) - 0.5], ovy = [Math.max(a.y0, b.y0) + 0.5, Math.min(a.y1, b.y1) - 0.5];
      if (ovx[1] - ovx[0] >= w) { const x = Math.floor((ovx[0] + ovx[1]) / 2) + 0.5 * (w % 2); pts = [[x, ca[1]], [x, cb[1]]]; }
      else if (ovy[1] - ovy[0] >= w) { const y = Math.floor((ovy[0] + ovy[1]) / 2) + 0.5 * (w % 2); pts = [[ca[0], y], [cb[0], y]]; }
      else pts = this.rng.chance(0.5) ? [ca, [cb[0], ca[1]], cb] : [ca, [ca[0], cb[1]], cb];
    }
    let shape = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const minx = Math.min(x0, x1) - w / 2, miny = Math.min(y0, y1) - w / 2, maxx = Math.max(x0, x1) + w / 2, maxy = Math.max(y0, y1) + w / 2;
      shape = union(shape, [[rectRing(minx, miny, maxx - minx, maxy - miny)]]);
    }
    // não invade as salas: recorta as salas que o corredor atravessa (e abre passagem nelas)
    const crossed = L.buildings.filter((b) => (A && b.id === A.bid) || (B && b.id === B.bid) || multiArea(intersection(shape, b.poly)) > 0.1);
    for (const b of crossed) shape = difference(shape, b.poly);
    if (!shape.length || multiArea(shape) < 0.3) { if (A && B) this.op_door({ between: [op.from, op.to], type: op.door || "porta" }); return; }
    const floor = resolveTex(op.floor || (A?.b?.floor !== "none" && A?.b?.floor) || "pedra_masmorra") || "pedra_masmorra";
    const wall = resolveWall(op.wall || A?.b?.wall || "pedra");
    const cb = addRoom(shape, { floor, wall, merge: false, L });
    if (!cb) return;
    const sym = op.id || `corredor_${L.rooms.length + 1}`;
    const bb = bboxOfMulti(cb.poly);
    replaceCollection("rooms", [...L.rooms, { id: sym, name: op.name || "Corredor", bid: cb.id, rect: [bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0], corridor: true }], [], L);
    // aberturas nas junções corredor ↔ salas
    const doorKind = op.door ? resolvePortal(op.door) : "arco";
    const crossedIds = new Set(crossed.map((b) => b.id));
    for (const b of L.buildings) {
      if (b.id === cb.id || !crossedIds.has(b.id)) continue;
      const edges = sharedEdges(cb.poly, b.poly);
      if (!edges.length) continue;
      edges.sort((x, y) => y.len - x.len);
      const e = edges[0];
      const dw = Math.min(e.len, Math.max(w, PORTAL_KINDS[doorKind]?.width || 1));
      this.placePortalOnEdge(e, doorKind, dw);
    }
  }

  placePortalOnEdge(e, kind, width) {
    const t = e.len / 2;
    let cx = e.a[0] + e.dir[0] * t, cy = e.a[1] + e.dir[1] * t;
    // alinha à grade quando possível
    const along = Math.abs(e.dir[0]) > 0.9 ? 0 : Math.abs(e.dir[1]) > 0.9 ? 1 : -1;
    if (along === 0) { const lo = Math.min(e.a[0], e.b[0]) + width / 2, hi = Math.max(e.a[0], e.b[0]) - width / 2; cx = Math.max(lo, Math.min(hi, Math.round(cx - width / 2) + width / 2)); }
    if (along === 1) { const lo = Math.min(e.a[1], e.b[1]) + width / 2, hi = Math.max(e.a[1], e.b[1]) - width / 2; cy = Math.max(lo, Math.min(hi, Math.round(cy - width / 2) + width / 2)); }
    const angle = Math.round((Math.atan2(e.dir[1], e.dir[0]) * 180) / Math.PI);
    // evita portas duplicadas no mesmo lugar
    const all = [...this.L.portals, ...this.newPortals];
    if (all.some((p) => Math.hypot(p.x - cx, p.y - cy) < 0.6)) return null;
    const p = { id: uid("p"), kind, x: r2(cx), y: r2(cy), angle: ((angle % 180) + 180) % 180, width };
    this.newPortals.push(p);
    return p;
  }

  op_door(op) {
    const L = this.L;
    const kind = resolvePortal(op.type || op.kind || "porta");
    const width = num(op.width, PORTAL_KINDS[kind]?.width || 1);
    if (op.between) {
      const [ra, rb] = op.between;
      const A = roomInfo(L, ra), B = roomInfo(L, rb);
      if (!A?.b || !B?.b) { this.warn(`Porta: salas não encontradas (${ra}, ${rb})`); return; }
      const edges = sharedEdges(A.b.poly, B.b.poly);
      if (!edges.length) { this.warn(`Porta: as salas ${ra} e ${rb} não são vizinhas (sem parede em comum)`); return; }
      edges.sort((x, y) => y.len - x.len);
      if (edges[0].len < width) { this.placePortalOnEdge(edges[0], kind, Math.max(0.5, Math.floor(edges[0].len * 2) / 2)); return; }
      this.placePortalOnEdge(edges[0], kind, width);
      return;
    }
    if (op.room && op.side) {
      const info = roomInfo(L, op.room);
      const b = roomBox(info);
      if (!b) { this.warn(`Porta: sala não encontrada (${op.room})`); return; }
      const side = String(op.side).toLowerCase();
      const off = num(op.offset, 0.5);
      let e;
      if (side.startsWith("n")) e = { a: [b.x0, b.y0], b: [b.x1, b.y0] };
      else if (side.startsWith("s")) e = { a: [b.x0, b.y1], b: [b.x1, b.y1] };
      else if (side.startsWith("w") || side.startsWith("o")) e = { a: [b.x0, b.y0], b: [b.x0, b.y1] };
      else e = { a: [b.x1, b.y0], b: [b.x1, b.y1] };
      const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      const dir = [(e.b[0] - e.a[0]) / len, (e.b[1] - e.a[1]) / len];
      const count = Math.max(1, Math.round(num(op.count, 1)));
      for (let i = 0; i < count; i++) {
        const f = count === 1 ? off : (i + 1) / (count + 1);
        const t = Math.max(width / 2, Math.min(len - width / 2, Math.round((len * f - width / 2) * 2) / 2 + width / 2));
        const sub = { a: [e.a[0] + dir[0] * (t - width / 2), e.a[1] + dir[1] * (t - width / 2)], b: [e.a[0] + dir[0] * (t + width / 2), e.a[1] + dir[1] * (t + width / 2)], len: width, dir };
        this.placePortalOnEdge(sub, kind, width);
      }
      return;
    }
    if (op.x != null && op.y != null) {
      const p = { id: uid("p"), kind, x: r2(num(op.x)), y: r2(num(op.y)), angle: num(op.angle, 0), width };
      // encaixa na parede mais próxima
      let best = null;
      for (const bd of L.buildings) for (const poly of bd.poly) for (const ring of poly) for (let i = 0; i < ring.length; i++) {
        const a = ring[i], c = ring[(i + 1) % ring.length];
        const r = distPointSeg([p.x, p.y], a, c);
        if (r.d < 1.2 && (!best || r.d < best.d)) best = { d: r.d, x: r.x, y: r.y, ang: (Math.atan2(c[1] - a[1], c[0] - a[0]) * 180) / Math.PI };
      }
      if (best) { p.x = r2(best.x); p.y = r2(best.y); p.angle = ((Math.round(best.ang) % 180) + 180) % 180; }
      else p.free = true;
      this.newPortals.push(p);
    }
  }
  op_window(op) { this.op_door({ ...op, type: op.type || "janela" }); }
  op_wall(op) {
    if (!op.points?.length) return;
    addEntity("walls", { id: uid("w"), points: op.points.map((p) => [this.clampX(num(p[0])), this.clampY(num(p[1]))]), style: resolveWall(op.style || "pedra"), closed: !!op.closed }, this.L);
  }

  // ===== objetos =====
  mkObject(id, x, y, { rot = 0, scale = 1, color = null, layer = null, flip = false } = {}) {
    const a = ASSETS[id];
    const o = { id: uid("o"), asset: id, x: r2(this.clampX(x)), y: r2(this.clampY(y)), rot: Math.round(rot) % 360, scale: r2(scale) };
    if (a.variants > 1) o.variant = this.rng.int(0, a.variants - 1);
    if (color && a.colorable) o.color = color;
    if (layer != null) o.layer = layer;
    if (flip) o.flip = true;
    this.newObjects.push(o);
    this.placer.add(o.x, o.y, objRadius(id, scale) * 0.85, layer ?? a.layer);
    this.created.objects.push(o.id);
    if (a.light) {
      const lt = { id: uid("l"), x: o.x, y: o.y, radius: a.light.radius, intensity: a.light.intensity, color: a.light.color, shadows: true, from: o.id };
      this.newLights.push(lt);
    }
    return o;
  }
  op_object(op) {
    const id = resolveAsset(op.asset || op.name);
    if (!id) { this.warn(`Objeto desconhecido: ${op.asset}`); return; }
    this.mkObject(id, num(op.x), num(op.y), { rot: num(op.rot ?? op.rotation, 0), scale: num(op.scale, 1), color: op.color, layer: op.layer ?? null, flip: !!op.flip });
  }
  op_objects(op) {
    const L = this.L;
    const ids = (op.assets || [op.asset]).map(resolveAsset).filter(Boolean);
    if (!ids.length) { this.warn(`Objetos desconhecidos: ${op.assets || op.asset}`); return; }
    const { box, poly, wall } = areaBox(L, op, this.doc);
    const inset = (wall || 0) / 2 + 0.08;
    const bx = { x0: box.x0 + inset, y0: box.y0 + inset, x1: box.x1 - inset, y1: box.y1 - inset };
    const count = Math.max(1, Math.min(200, Math.round(num(op.count, 1))));
    const arrange = String(op.arrange || "random").toLowerCase();
    const inside = (x, y, r) => (!poly || (pointInMulti([x, y], poly) && pointInMulti([x + r * 0.7, y], poly) && pointInMulti([x - r * 0.7, y], poly) && pointInMulti([x, y + r * 0.7], poly) && pointInMulti([x, y - r * 0.7], poly)));
    const scale = num(op.scale, 1);
    let placed = 0;
    const tryPlace = (id, x, y, rot = 0) => {
      const a = ASSETS[id];
      const sz = a.size, rr = objRadius(id, scale);
      const [hw, hh] = Math.abs(Math.sin((rot * Math.PI) / 180)) > 0.7 ? [sz[1] / 2, sz[0] / 2] : [sz[0] / 2, sz[1] / 2];
      x = Math.max(bx.x0 + hw * scale, Math.min(bx.x1 - hw * scale, x));
      y = Math.max(bx.y0 + hh * scale, Math.min(bx.y1 - hh * scale, y));
      if (!inside(x, y, rr)) return false;
      if (!this.placer.free(x, y, rr * 0.85, op.layer ?? a.layer)) return false;
      this.mkObject(id, x, y, { rot, scale, color: op.color, layer: op.layer ?? null });
      placed++;
      return true;
    };
    if (arrange.startsWith("around")) {
      const target = resolveAsset(arrange.split(":")[1] || op.target || "mesa");
      const per = Math.max(1, Math.round(num(op.per, 4)));
      const centers = [...L.objects, ...this.newObjects].filter((o) => o.asset === target && o.x >= box.x0 - 0.5 && o.x <= box.x1 + 0.5 && o.y >= box.y0 - 0.5 && o.y <= box.y1 + 0.5);
      for (const c of centers) {
        const ta = ASSETS[c.asset];
        const id = ids[0];
        const rr = (Math.max(...ta.size) / 2) * (c.scale || 1) + Math.max(...ASSETS[id].size) * 0.35;
        const round = Math.abs(ta.size[0] - ta.size[1]) < 0.2;
        const slots = [];
        if (round) for (let i = 0; i < per; i++) { const ang = (i / per) * Math.PI * 2 - Math.PI / 2; slots.push([c.x + Math.cos(ang) * rr, c.y + Math.sin(ang) * rr, (ang * 180) / Math.PI + 270]); }
        else {
          const [tw, th] = ta.size.map((v) => v * (c.scale || 1));
          const sideCount = Math.max(1, Math.floor(tw / 0.9));
          for (let i = 0; i < sideCount && slots.length < per; i++) { const x = c.x - tw / 2 + (tw * (i + 0.5)) / sideCount; slots.push([x, c.y - th / 2 - 0.3, 180]); if (slots.length < per) slots.push([x, c.y + th / 2 + 0.3, 0]); }
          if (slots.length < per) slots.push([c.x - tw / 2 - 0.3, c.y, 90]);
          if (slots.length < per) slots.push([c.x + tw / 2 + 0.3, c.y, 270]);
        }
        for (const [x, y, rot] of slots.slice(0, per)) {
          const a = ASSETS[id];
          if (!inside(x, y, 0.2)) continue;
          this.mkObject(id, x, y, { rot: ((rot % 360) + 360) % 360, scale, layer: op.layer ?? null });
          placed++;
        }
      }
      return;
    }
    if (arrange === "grid") {
      const cols = Math.max(1, Math.round(num(op.cols, Math.ceil(Math.sqrt(count * ((bx.x1 - bx.x0) / Math.max(1, bx.y1 - bx.y0)))))));
      const rows = Math.max(1, Math.ceil(count / cols));
      let k = 0;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols && k < count; i++, k++) {
        const x = bx.x0 + ((bx.x1 - bx.x0) * (i + 0.5)) / cols, y = bx.y0 + ((bx.y1 - bx.y0) * (j + 0.5)) / rows;
        tryPlace(ids[k % ids.length], x, y, num(op.rot, 0));
      }
      return;
    }
    if (arrange === "center") {
      const cx = (bx.x0 + bx.x1) / 2, cy = (bx.y0 + bx.y1) / 2;
      for (let i = 0; i < count; i++) {
        const ang = (i / Math.max(1, count)) * Math.PI * 2, d = count > 1 ? 1.4 : 0;
        if (!tryPlace(ids[i % ids.length], cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, num(op.rot, 0))) tryPlace(ids[i % ids.length], cx + this.rng.range(-1.5, 1.5), cy + this.rng.range(-1.5, 1.5), num(op.rot, 0));
      }
      return;
    }
    if (arrange === "corners") {
      const cs = [[bx.x0, bx.y0, 0], [bx.x1, bx.y0, 90], [bx.x1, bx.y1, 180], [bx.x0, bx.y1, 270]];
      for (let i = 0; i < Math.min(4, count); i++) { const [x, y, rot] = cs[i]; tryPlace(ids[i % ids.length], x, y, op.rot != null ? num(op.rot) : rot); }
      return;
    }
    if (arrange === "walls" || arrange === "wall" || arrange === "along_walls") {
      const sides = [
        { a: [bx.x0, bx.y0], b: [bx.x1, bx.y0], rot: 0, n: [0, 1] },
        { a: [bx.x1, bx.y0], b: [bx.x1, bx.y1], rot: 90, n: [-1, 0] },
        { a: [bx.x0, bx.y1], b: [bx.x1, bx.y1], rot: 180, n: [0, -1] },
        { a: [bx.x0, bx.y0], b: [bx.x0, bx.y1], rot: 270, n: [1, 0] },
      ];
      const wanted = op.side ? sides.filter((s, i) => String(op.side).toLowerCase().startsWith(["n", "e", "s", "w"][i]) || String(op.side).toLowerCase().startsWith(["n", "l", "s", "o"][i])) : this.rng.shuffle(sides.slice());
      let k = 0, guard = 0;
      while (placed < count && guard++ < count * 8) {
        const s = wanted[k % wanted.length]; k++;
        const id = ids[placed % ids.length], a = ASSETS[id];
        const depth = (a.size[1] * scale) / 2;
        const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
        const f = this.rng.range(0.12, 0.88);
        const x = s.a[0] + (s.b[0] - s.a[0]) * f + s.n[0] * depth, y = s.a[1] + (s.b[1] - s.a[1]) * f + s.n[1] * depth;
        if (len < a.size[0]) continue;
        tryPlace(id, x, y, a.wallAlign || op.face !== false ? s.rot : 0);
      }
      return;
    }
    // aleatório
    let guard = 0;
    while (placed < count && guard++ < count * 25) {
      const id = ids[placed % ids.length];
      tryPlace(id, this.rng.range(bx.x0, bx.x1), this.rng.range(bx.y0, bx.y1), op.rot != null ? num(op.rot) : this.rng.chance(0.5) ? 0 : this.rng.int(0, 23) * 15);
    }
    if (placed < count) this.warn(`Só coube ${placed} de ${count} ${ids.join("/")} em ${op.room || "área"}`);
  }

  // ===== mobiliar por tema =====
  op_furnish(op) {
    const L = this.L, info = roomInfo(L, op.room);
    if (!info) { this.warn(`Mobiliar: sala não encontrada (${op.room})`); return; }
    const theme = norm(op.theme || op.style || "taverna");
    const box = roomBox(info);
    const area = (box.x1 - box.x0) * (box.y1 - box.y0);
    const k = Math.max(0.5, Math.min(3, area / 40)) * (num(op.density, 1));
    const n = (v) => Math.max(1, Math.round(v * k));
    const R = op.room;
    const T = FURNISH[theme] || FURNISH[Object.keys(FURNISH).find((t) => theme.includes(t) || t.includes(theme))] || FURNISH.taverna;
    for (const step of T(n, area)) this.op_objects({ room: R, ...step });
    if (op.lights !== false && L.ambient.enabled) {
      const lightAsset = theme.includes("templo") || theme.includes("cripta") || theme.includes("biblioteca") ? "candelabro" : "tocha";
      const have = this.newObjects.some((o) => ASSETS[o.asset]?.light && o.x >= box.x0 && o.x <= box.x1 && o.y >= box.y0 && o.y <= box.y1);
      if (!have) this.op_objects({ room: R, asset: lightAsset, count: Math.max(1, Math.round(area / 30)), arrange: lightAsset === "tocha" ? "walls" : "random" });
    }
  }

  // ===== luzes =====
  op_light(op) {
    const pr = LIGHT_PRESETS[fuzzy(op.preset || "tocha", LIGHT_PRESETS)] || LIGHT_PRESETS.tocha;
    this.newLights.push({ id: uid("l"), x: r2(this.clampX(num(op.x))), y: r2(this.clampY(num(op.y))), radius: num(op.radius, pr.radius), intensity: num(op.intensity, pr.intensity), color: op.color || pr.color, shadows: op.shadows !== false });
  }
  op_lights(op) {
    const asset = op.asset ? resolveAsset(op.asset) : (op.preset === "vela" ? "velas" : op.preset === "lanterna" ? "lanterna" : "tocha");
    this.op_objects({ ...op, asset, arrange: op.arrange || (asset === "tocha" ? "walls" : "random"), count: num(op.count, 2) });
  }

  // ===== terreno, água, caverna =====
  terrainSlot(tex) {
    const L = this.L;
    let idx = L.terrain.layers.findIndex((ly, i) => i > 0 && ly.tex === tex);
    if (idx > 0) return idx;
    idx = L.terrain.layers.findIndex((ly, i) => i > 0 && (!ly.mask || ly.mask.isEmpty()));
    if (idx > 0) {
      const layer = L.terrain.layers[idx], before = layer.tex;
      pushCustom({ label: "Textura do terreno", undo: () => (layer.tex = before), redo: () => (layer.tex = tex), kinds: ["terrain"], L });
      return idx;
    }
    if (L.terrain.layers.length < 8) {
      const nl = { tex, mask: null };
      pushCustom({ label: "Novo espaço de terreno", undo: () => { const i = L.terrain.layers.indexOf(nl); if (i >= 0) L.terrain.layers.splice(i, 1); }, redo: () => L.terrain.layers.push(nl), kinds: ["terrain"], L });
      return L.terrain.layers.length - 1;
    }
    return L.terrain.layers.length - 1;
  }
  op_terrain(op) {
    const L = this.L;
    const tex = resolveTex(op.texture || op.tex || "terra", ["terrain", "floor", "pattern"]);
    if (!tex) { this.warn(`Textura desconhecida: ${op.texture}`); return; }
    if (!L.terrain.enabled) setLevelProp(["terrain", "enabled"], true, L);
    if (op.fill || op.base) {
      const layer = L.terrain.layers[0], before = layer.tex;
      pushCustom({ label: "Base do terreno", undo: () => (layer.tex = before), redo: () => (layer.tex = tex), kinds: ["terrain"], L });
      return;
    }
    const slot = this.terrainSlot(tex);
    const m = ensureMask(this.doc, L, slot);
    const sh = op.shape || op;
    const recs = [];
    m.beginStroke();
    const rect = paintShapeMask(m, sh, { soft: op.soft !== false });
    recs.push(m.endStroke());
    if (rect) for (let j = slot + 1; j < L.terrain.layers.length; j++) {
      const mj = L.terrain.layers[j].mask;
      if (!mj) continue;
      mj.beginStroke();
      paintShapeMask(mj, sh, { mode: "sub", soft: op.soft !== false });
      recs.push(mj.endStroke());
    }
    pushMaskStroke("Terreno", recs, ["terrain"], L);
  }
  op_terrain_noise(op) {
    // manchas naturais de uma textura (ex.: terra no meio da grama)
    const L = this.L;
    const tex = resolveTex(op.texture || "terra", ["terrain", "floor", "pattern"]);
    if (!tex) return;
    if (!L.terrain.enabled) setLevelProp(["terrain", "enabled"], true, L);
    const slot = this.terrainSlot(tex);
    const m = ensureMask(this.doc, L, slot);
    const { box } = areaBox(L, op, this.doc);
    const cover = Math.max(0.05, Math.min(0.9, num(op.cover, 0.3)));
    const scale = num(op.scale, 6);
    const rng = this.rng;
    m.beginStroke();
    const seedX = rng.range(0, 100), seedY = rng.range(0, 100);
    for (let y = box.y0; y < box.y1; y += 0.5) for (let x = box.x0; x < box.x1; x += 0.5) {
      const v = smoothNoise(x / scale + seedX, y / scale + seedY);
      if (v > 0.5 + (0.5 - cover) * 0.55) m.paint(x * MASK_RES, y * MASK_RES, 0.55 * MASK_RES * (0.7 + rng.next() * 0.6), { hardness: 0.2, strength: 0.6, mode: "add" });
    }
    pushMaskStroke("Terreno", [m.endStroke()], ["terrain"], L);
  }
  op_water(op) {
    const L = this.L;
    const m = ensureMask(this.doc, L, "water");
    if (op.style) setLevelProp(["water", "style"], resolveWater(op.style), L, ["water"]);
    m.beginStroke();
    paintShapeMask(m, op.shape || op, { mode: op.erase ? "sub" : "add" });
    pushMaskStroke("Água", [m.endStroke()], ["water"], L);
  }
  op_river(op) { this.op_path({ ...op, style: op.style && PATH_STYLES[op.style] ? op.style : (num(op.width, 2.5) < 1.6 ? "riacho" : String(op.style || "").includes("lava") ? "rio_lava" : "rio") }); }
  op_cave(op) {
    const L = this.L;
    const m = ensureMask(this.doc, L, op.open ? "open" : "dug");
    if (op.style) setLevelProp(["cave", "style"], fuzzy(op.style, ROCK_STYLES) || "rocha_cinza", L, ["cave"]);
    if (op.floor) setLevelProp(["cave", "floor"], resolveTex(op.floor, ["terrain", "floor"]) || "pedra_caverna", L, ["cave"]);
    if (op.fill) setLevelProp(["cave", "fill"], op.fill === "band" ? "band" : "all", L, ["cave"]);
    m.beginStroke();
    paintShapeMask(m, op.shape || op, { mode: op.erase ? "sub" : "add" });
    pushMaskStroke("Caverna", [m.endStroke()], ["cave"], L);
  }
  op_cave_generate(op) {
    const L = this.L;
    const { box } = areaBox(L, op, this.doc);
    const m = ensureMask(this.doc, L, "dug");
    const rng = new RNG(num(op.seed, this.rng.int(1, 1e9)));
    const step = 0.5;
    const gw = Math.max(4, Math.round((box.x1 - box.x0) / step)), gh = Math.max(4, Math.round((box.y1 - box.y0) / step));
    const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const label = (g) => {
      const lab = new Int32Array(g.length).fill(-1), sizes = [], cellsOf = [];
      let cur = 0;
      for (let i = 0; i < g.length; i++) {
        if (g[i] || lab[i] >= 0) continue;
        const stack = [i], list = []; lab[i] = cur;
        while (stack.length) { const k = stack.pop(); list.push(k); const x = k % gw, y = (k / gw) | 0; for (const [dx, dy] of N4) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; const kk = yy * gw + xx; if (!g[kk] && lab[kk] < 0) { lab[kk] = cur; stack.push(kk); } } }
        sizes.push(list.length); cellsOf.push(list); cur++;
      }
      return { lab, sizes, cellsOf };
    };
    const carve = (g, cx, cy, r) => { for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if (x >= 2 && y >= 2 && x < gw - 2 && y < gh - 2 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) g[y * gw + x] = 0; };
    let g, lab, best = -1, fill = Math.max(0.3, Math.min(0.6, num(op.density, 0.46)));
    for (let attempt = 0; attempt < 5; attempt++) {
      g = new Uint8Array(gw * gh);
      for (let i = 0; i < g.length; i++) { const x = i % gw, y = (i / gw) | 0; g[i] = x < 2 || y < 2 || x >= gw - 2 || y >= gh - 2 ? 1 : rng.chance(fill) ? 1 : 0; }
      for (let it = 0; it < 5; it++) {
        const n = new Uint8Array(g.length);
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
          let c = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; c += xx < 0 || yy < 0 || xx >= gw || yy >= gh ? 1 : g[yy * gw + xx]; }
          n[y * gw + x] = c >= 5 ? 1 : 0;
        }
        g = n;
      }
      // liga as regiões soltas à principal com túneis sinuosos
      let L1 = label(g);
      const order = L1.sizes.map((n, i) => i).sort((a, b) => L1.sizes[b] - L1.sizes[a]);
      if (!order.length) { fill -= 0.04; continue; }
      const connected = L1.cellsOf[order[0]].slice();
      for (const ri of order.slice(1)) {
        if (L1.sizes[ri] < 10) continue;
        const A = L1.cellsOf[ri];
        let bd = Infinity, pa = 0, pb = 0;
        const sa = Math.max(1, Math.floor(A.length / 150)), sb = Math.max(1, Math.floor(connected.length / 300));
        for (let i = 0; i < A.length; i += sa) for (let j = 0; j < connected.length; j += sb) {
          const a = A[i], b = connected[j];
          const d = ((a % gw) - (b % gw)) ** 2 + (((a / gw) | 0) - ((b / gw) | 0)) ** 2;
          if (d < bd) { bd = d; pa = a; pb = b; }
        }
        let x = pa % gw, y = (pa / gw) | 0;
        const tx = pb % gw, ty = (pb / gw) | 0;
        const r = rng.range(1.1, 1.8);
        for (let k = 0; k < 400; k++) {
          carve(g, x, y, r);
          const dx = tx - x, dy = ty - y, dist = Math.hypot(dx, dy);
          if (dist < 1) break;
          const ang = Math.atan2(dy, dx) + rng.range(-0.7, 0.7);
          x += Math.cos(ang); y += Math.sin(ang);
        }
        carve(g, tx, ty, r);
        for (const c of A) connected.push(c);
      }
      L1 = label(g);
      lab = L1.lab;
      best = L1.sizes.indexOf(Math.max(...L1.sizes));
      const frac = L1.sizes[best] / ((gw - 4) * (gh - 4));
      if (frac >= 0.34 || attempt === 4) break;
      fill -= 0.035;
    }
    m.beginStroke();
    let rect = null;
    for (let i = 0; i < g.length; i++) if (lab[i] === best) {
      const x = box.x0 + (i % gw) * step + step / 2, y = box.y0 + ((i / gw) | 0) * step + step / 2;
      const r = m.paint(x * MASK_RES, y * MASK_RES, step * 1.15 * MASK_RES, { hardness: 0.2, strength: 0.85, mode: "add" });
      if (r) rect = rect ? { x0: Math.min(rect.x0, r.x0), y0: Math.min(rect.y0, r.y0), x1: Math.max(rect.x1, r.x1), y1: Math.max(rect.y1, r.y1) } : r;
    }
    if (rect) m.blurRect(rect, 3);
    pushMaskStroke("Gerar caverna", [m.endStroke()], ["cave"], L);
    if (op.fill) setLevelProp(["cave", "fill"], op.fill === "band" ? "band" : "all", L, ["cave"]);
  }

  // ===== caminhos, padrões, espalhar =====
  op_path(op) {
    const style = resolvePath(op.style || "estrada_terra");
    const pts = (op.points || []).map((p) => [r2(num(p[0])), r2(num(p[1]))]);
    if (pts.length < 2) { this.warn("Caminho precisa de 2+ pontos"); return; }
    const st = PATH_STYLES[style];
    addEntity("paths", { id: uid("pa"), points: pts, style, width: num(op.width, st.width), layer: st.layer }, this.L);
  }
  op_pattern(op) {
    const ring = shapeRing(op.shape || op);
    if (!ring) return;
    const tex = resolveTex(op.texture || op.tex || "paralelepipedo") || "paralelepipedo";
    const e = { id: uid("pt"), poly: [[ring.map((p) => [r2(p[0]), r2(p[1])])]], tex, opacity: num(op.opacity, 1), layer: op.layer ?? 100 };
    if (op.color) e.color = op.color;
    if (op.soft) e.soft = num(op.soft, 0.3);
    if (op.outline) e.outline = true;
    addEntity("patterns", e, this.L);
  }
  op_scatter(op) {
    const L = this.L;
    const ids = (op.assets || [op.asset]).map(resolveAsset).filter(Boolean);
    if (!ids.length) { this.warn(`Espalhar: objetos desconhecidos (${op.assets})`); return; }
    const { box } = op.shape ? { box: (() => { const r = shapeRing(op.shape); const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; })() } : areaBox(L, op, this.doc);
    const ring = op.shape ? shapeRing(op.shape) : null;
    const density = Math.max(0.02, Math.min(1, num(op.density, 0.35)));
    const avoidRooms = op.avoid_rooms !== false && op.avoidRooms !== false;
    const avoidWater = op.avoid_water !== false;
    const avg = ids.reduce((s, id) => s + Math.max(...ASSETS[id].size), 0) / ids.length;
    const area = (box.x1 - box.x0) * (box.y1 - box.y0);
    const count = op.count != null ? Math.max(1, Math.min(500, Math.round(num(op.count, 1)))) : 0;
    const tries = count ? count * 80 : Math.min(4000, Math.round((area / (avg * avg)) * density * 2.2));
    const water = L.water.mask;
    const dug = L.cave.dug && !L.cave.dug.isEmpty() ? L.cave.dug : null;
    const caveAll = dug && (L.cave.fill || "all") === "all";
    let placed = 0;
    const sMin = num(op.scaleMin, 0.8), sMax = num(op.scaleMax, 1.2);
    for (let i = 0; i < tries; i++) {
      const x = this.rng.range(box.x0, box.x1), y = this.rng.range(box.y0, box.y1);
      if (ring && !pointInMulti([x, y], [[ring]])) continue;
      if (avoidRooms && L.buildings.some((b) => pointInMulti([x, y], b.poly))) continue;
      if (avoidWater && water && water.sampleCell(x, y) > 60) continue;
      const id = ids[this.rng.int(0, ids.length - 1)];
      const sc = r2(this.rng.range(sMin, sMax));
      const rr = objRadius(id, sc);
      if (caveAll && op.in_rock !== true) { const k = rr * 0.6; if (dug.sampleCell(x, y) < 200 || dug.sampleCell(x + k, y) < 140 || dug.sampleCell(x - k, y) < 140 || dug.sampleCell(x, y + k) < 140 || dug.sampleCell(x, y - k) < 140) continue; }
      if (avoidRooms && L.paths.some((p) => { const w = (p.width || 1) / 2 + rr * 0.55; for (let k = 0; k < p.points.length - 1; k++) if (distPointSeg([x, y], p.points[k], p.points[k + 1]).d < w) return true; return false; })) continue;
      const a = ASSETS[id];
      if (!this.placer.free(x, y, rr * num(op.spacing, 0.8), a.layer)) continue;
      this.mkObject(id, x, y, { rot: this.rng.int(0, 359), scale: sc, flip: this.rng.chance(0.5) });
      placed++;
      if (count && placed >= count) break;
    }
    if (!placed) this.warn(`Espalhar: não achei espaço livre para ${ids.join(", ")}`);
  }

  // ===== telhados, textos, notas =====
  op_roof(op) {
    let x, y, w, h;
    if (op.room) { const b = roomBox(roomInfo(this.L, op.room)); if (!b) { this.warn(`Telhado: sala não encontrada (${op.room})`); return; } x = b.x0 - 0.2; y = b.y0 - 0.2; w = b.x1 - b.x0 + 0.4; h = b.y1 - b.y0 + 0.4; }
    else { x = num(op.x); y = num(op.y); w = num(op.w ?? op.width, 4); h = num(op.h ?? op.height, 4); }
    const types = { quatro_aguas: 1, duas_aguas: 1, conico: 1, plano: 1 };
    const type = types[norm(op.type)] ? norm(op.type) : "quatro_aguas";
    const r = { id: uid("r"), x: r2(x), y: r2(y), w: r2(w), h: r2(h), type, style: resolveRoof(op.style || "telha") };
    if (op.chimney) r.chimney = true;
    if (op.dir) r.dir = op.dir === "v" ? "v" : "h";
    addEntity("roofs", r, this.L);
  }
  op_label(op) {
    let x = num(op.x), y = num(op.y);
    if (op.room && op.x == null) { const b = roomBox(roomInfo(this.L, op.room)); if (b) { x = (b.x0 + b.x1) / 2; y = (b.y0 + b.y1) / 2; } }
    this.newLabels.push({ id: uid("t"), x: r2(x), y: r2(y), text: String(op.text || "").slice(0, 200), font: op.font || "Cinzel", size: num(op.size, 0.8), color: op.color || "#f3e6c4", outline: op.outline || "#1a1410", outlineWidth: 0.12 });
  }
  op_note(op) {
    let x = num(op.x), y = num(op.y);
    if (op.room && op.x == null) { const b = roomBox(roomInfo(this.L, op.room)); if (b) { x = b.x0 + 0.6; y = b.y0 + 0.9; } }
    this.newNotes.push({ id: uid("n"), x: r2(x), y: r2(y), title: String(op.title || "Nota").slice(0, 120), text: String(op.text || "").slice(0, 6000), room: op.room || undefined });
  }
  op_remove(op) {
    const L = this.L;
    if (Array.isArray(op.ids) && op.ids.length) {
      for (const c of ["objects", "lights", "portals", "paths", "walls", "patterns", "roofs", "labels", "notes"]) {
        const ids = L[c].filter((e) => op.ids.includes(e.id)).map((e) => e.id);
        if (ids.length) removeEntities(c, ids, L);
      }
      return;
    }
    const kind = { objetos: "objects", objects: "objects", luzes: "lights", lights: "lights", portas: "portals", doors: "portals", caminhos: "paths", paths: "paths", textos: "labels", labels: "labels", notas: "notes", notes: "notes", telhados: "roofs", roofs: "roofs" }[norm(op.kind || "objects")] || "objects";
    const { box } = areaBox(L, op, this.doc);
    const assetF = op.asset ? resolveAsset(op.asset) : null;
    const ids = L[kind].filter((e) => {
      const x = e.x ?? e.points?.[0]?.[0], y = e.y ?? e.points?.[0]?.[1];
      if (x == null) return false;
      if (assetF && e.asset !== assetF) return false;
      return x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;
    }).map((e) => e.id);
    if (ids.length) removeEntities(kind, ids, L);
  }

  // ===== geradores procedurais =====
  op_generate(op) {
    const gen = GENERATORS[norm(op.kind || op.type || "dungeon")];
    if (!gen) { this.warn(`Gerador desconhecido: ${op.kind}`); return; }
    const ops = gen({ doc: this.doc, L: this.L, rng: new RNG(num(op.seed, this.rng.int(1, 1e9))), ...op });
    for (const o of ops) { try { this.apply(o); } catch (e) { this.warn(`gerador: ${e.message}`); } }
  }
}

function smoothNoise(x, y) {
  const s = (a, b) => Math.sin(a * 1.7 + b * 3.1) * 0.5 + Math.sin(a * 0.73 - b * 1.31 + 1.7) * 0.3 + Math.sin(a * 2.9 + b * 0.37 + 4.2) * 0.2;
  return 0.5 + 0.5 * s(x, y);
}

// ---------- modelos de mobília ----------
const FURNISH = {
  taverna: (n) => [
    { asset: "balcao", count: 1, arrange: "walls", side: "n" },
    { asset: "prateleira_garrafas", count: 1, arrange: "walls", side: "n" },
    { asset: "lareira", count: 1, arrange: "walls", side: "e" },
    { asset: "mesa_redonda", count: n(3), arrange: "grid" },
    { asset: "cadeira", arrange: "around:mesa_redonda", per: 4 },
    { assets: ["barril", "barril", "caixote"], count: n(3), arrange: "corners" },
    { asset: "banco", count: n(1), arrange: "walls" },
  ],
  quarto: (n) => [
    { asset: "cama", count: Math.min(2, n(1)), arrange: "walls", side: "n" },
    { asset: "bau", count: 1, arrange: "walls" },
    { asset: "armario", count: 1, arrange: "walls" },
    { asset: "tapete", count: 1, arrange: "center", layer: 100 },
    { asset: "mesa_pequena", count: 1, arrange: "corners" },
    { asset: "vela", count: 1, arrange: "random" },
  ],
  quarto_nobre: (n) => [
    { asset: "cama_casal", count: 1, arrange: "walls", side: "n" },
    { asset: "tapete_redondo", count: 1, arrange: "center", layer: 100 },
    { asset: "armario", count: 1, arrange: "walls" },
    { asset: "escrivaninha", count: 1, arrange: "walls" },
    { asset: "cadeira_estofada", count: 1, arrange: "random" },
    { asset: "bau", count: 1, arrange: "walls" },
    { asset: "candelabro", count: 1, arrange: "corners" },
  ],
  biblioteca: (n) => [
    { asset: "estante", count: n(5), arrange: "walls" },
    { asset: "mesa_retangular", count: Math.max(1, n(1)), arrange: "center" },
    { asset: "cadeira", arrange: "around:mesa_retangular", per: 4 },
    { asset: "tapete", count: 1, arrange: "center", layer: 100 },
    { asset: "livros", count: n(3), arrange: "random" },
  ],
  cozinha: (n) => [
    { asset: "fogao", count: 1, arrange: "walls", side: "n" },
    { asset: "mesa_retangular", count: 1, arrange: "center" },
    { asset: "banquinho", arrange: "around:mesa_retangular", per: 4 },
    { assets: ["barril", "sacos", "jarros", "caixote"], count: n(4), arrange: "walls" },
    { asset: "lenha", count: 1, arrange: "corners" },
    { asset: "prateleira_garrafas", count: 1, arrange: "walls" },
  ],
  templo: (n) => [
    { asset: "altar", count: 1, arrange: "walls", side: "n" },
    { asset: "pilar_redondo", count: n(4), arrange: "grid", cols: 2 },
    { asset: "tapete", count: 1, arrange: "center", layer: 100, color: "#7a1f2a" },
    { asset: "banco", count: n(4), arrange: "grid" },
    { asset: "velas", count: n(3), arrange: "corners" },
    { asset: "estatua", count: Math.min(2, n(1)), arrange: "corners" },
  ],
  capela: (n) => FURNISH.templo(n),
  cripta: (n) => [
    { asset: "sarcofago", count: n(3), arrange: "grid" },
    { assets: ["caixao", "ossos", "cranio"], count: n(4), arrange: "random" },
    { asset: "teia", count: 2, arrange: "corners", layer: 700 },
    { asset: "rachadura", count: n(2), arrange: "random", layer: 100 },
    { asset: "velas", count: n(2), arrange: "random" },
  ],
  prisao: (n) => [
    { asset: "jaula", count: n(2), arrange: "walls" },
    { asset: "correntes", count: n(3), arrange: "walls" },
    { assets: ["ossos", "cranio", "sangue"], count: n(3), arrange: "random" },
    { asset: "mesa_pequena", count: 1, arrange: "corners" },
    { asset: "banquinho", count: 1, arrange: "random" },
  ],
  tortura: (n) => [...FURNISH.prisao(n), { asset: "sangue", count: n(2), arrange: "random", layer: 100 }, { asset: "bancada", count: 1, arrange: "walls" }],
  arsenal: (n) => [
    { asset: "armeiro", count: n(3), arrange: "walls" },
    { asset: "manequim", count: n(2), arrange: "random" },
    { assets: ["caixote", "barril", "bau"], count: n(3), arrange: "corners" },
    { asset: "bancada", count: 1, arrange: "walls" },
  ],
  quartel: (n) => [
    { asset: "cama", count: n(4), arrange: "walls" },
    { asset: "bau", count: n(3), arrange: "walls" },
    { asset: "mesa_retangular", count: 1, arrange: "center" },
    { asset: "banco", count: 2, arrange: "random" },
    { asset: "armeiro", count: 1, arrange: "walls" },
  ],
  laboratorio: (n) => [
    { asset: "mesa_alquimia", count: n(2), arrange: "walls" },
    { asset: "caldeirao", count: 1, arrange: "center" },
    { asset: "estante", count: n(2), arrange: "walls" },
    { asset: "circulo_magico", count: 1, arrange: "center", layer: 100 },
    { assets: ["livros", "velas"], count: n(3), arrange: "random" },
  ],
  mago: (n) => FURNISH.laboratorio(n),
  tesouro: (n) => [
    { asset: "tesouro", count: n(2), arrange: "center" },
    { asset: "bau_tesouro", count: n(2), arrange: "walls" },
    { asset: "bau", count: n(2), arrange: "corners" },
    { asset: "pilar_quadrado", count: 2, arrange: "corners" },
  ],
  deposito: (n) => [
    { assets: ["caixotes_pilha", "caixote", "barril", "sacos", "barril_deitado"], count: n(7), arrange: "walls" },
    { assets: ["caixote", "sacos"], count: n(2), arrange: "random" },
  ],
  adega: (n) => [{ asset: "tonel", count: n(2), arrange: "walls" }, { assets: ["barril_deitado", "barril"], count: n(6), arrange: "walls" }, { asset: "prateleira_garrafas", count: n(2), arrange: "walls" }],
  salao: (n) => [
    { asset: "trono", count: 1, arrange: "walls", side: "n" },
    { asset: "mesa_longa", count: Math.max(1, n(1)), arrange: "center" },
    { asset: "cadeira", arrange: "around:mesa_longa", per: 8 },
    { asset: "pilar_redondo", count: n(4), arrange: "corners" },
    { asset: "tapete", count: 1, arrange: "walls", side: "s", layer: 100 },
    { asset: "lustre", count: 1, arrange: "center", layer: 700 },
  ],
  salao_nobre: (n) => FURNISH.salao(n),
  trono: (n) => FURNISH.salao(n),
  loja: (n) => [
    { asset: "balcao", count: 1, arrange: "walls" },
    { asset: "prateleira_garrafas", count: n(2), arrange: "walls" },
    { assets: ["caixote", "barril", "sacos", "jarros"], count: n(4), arrange: "walls" },
    { asset: "bau", count: 1, arrange: "corners" },
  ],
  ferraria: (n) => [
    { asset: "forja", count: 1, arrange: "walls" },
    { asset: "bigorna", count: 1, arrange: "center" },
    { asset: "bancada", count: 1, arrange: "walls" },
    { assets: ["barril", "lenha", "armeiro"], count: n(3), arrange: "walls" },
  ],
  estudo: (n) => [{ asset: "escrivaninha", count: 1, arrange: "walls" }, { asset: "estante", count: n(2), arrange: "walls" }, { asset: "cadeira_estofada", count: 1, arrange: "random" }, { asset: "tapete_redondo", count: 1, arrange: "center", layer: 100 }],
  caverna: (n) => [
    { assets: ["estalagmite", "estalagmites", "pedra", "pedra_pequena"], count: n(6), arrange: "random" },
    { assets: ["cogumelos", "poca", "ossos"], count: n(3), arrange: "random" },
  ],
  covil: (n) => [{ asset: "ninho", count: 1, arrange: "center" }, { assets: ["ossos", "cranio", "tesouro"], count: n(4), arrange: "random" }, { assets: ["estalagmite", "pedra"], count: n(3), arrange: "walls" }],
  mina: (n) => [{ asset: "carrinho_mina", count: 1, arrange: "random" }, { asset: "suporte_mina", count: n(2), arrange: "random", layer: 700 }, { assets: ["minerio", "ferramentas", "caixote", "lanterna"], count: n(4), arrange: "walls" }],
  acampamento: (n) => [{ asset: "fogueira", count: 1, arrange: "center" }, { asset: "tenda", count: n(2), arrange: "walls" }, { asset: "saco_dormir", count: n(2), arrange: "random" }, { assets: ["lenha", "toco", "caixote"], count: n(2), arrange: "random" }],
};

// ---------- geradores (produzem operações) ----------
const GENERATORS = {
  dungeon: genDungeon, masmorra: genDungeon,
  cave: genCave, caverna: genCave,
  forest: genForest, floresta: genForest,
  village: genVillage, vila: genVillage,
};

function genDungeon({ doc, rng, area, themes, floor = "pedra_masmorra", wall = "pedra_escura", rooms: nRooms }) {
  const ops = [];
  const A = area ? { x: area.x ?? area[0], y: area.y ?? area[1], w: area.w ?? area[2], h: area.h ?? area[3] } : { x: 1, y: 1, w: doc.width - 2, h: doc.height - 2 };
  const leaves = [];
  const split = (r, depth) => {
    const canH = r.w >= 14, canV = r.h >= 12;
    if (depth > 4 || (!canH && !canV) || (depth >= 2 && rng.chance(0.15))) { leaves.push(r); return; }
    const horiz = canH && (!canV || r.w / r.h > 1.15 || (r.w / r.h > 0.85 && rng.chance(0.5)));
    if (horiz) { const s = Math.round(r.w * rng.range(0.38, 0.62)); split({ x: r.x, y: r.y, w: s, h: r.h }, depth + 1); split({ x: r.x + s, y: r.y, w: r.w - s, h: r.h }, depth + 1); }
    else { const s = Math.round(r.h * rng.range(0.38, 0.62)); split({ x: r.x, y: r.y, w: r.w, h: s }, depth + 1); split({ x: r.x, y: r.y + s, w: r.w, h: r.h - s }, depth + 1); }
  };
  split(A, 0);
  const pal = themes || ["deposito", "cripta", "prisao", "arsenal", "tesouro", "templo", "quartel", "laboratorio", "biblioteca"];
  const rooms = [];
  leaves.slice(0, nRooms || 99).forEach((lf, i) => {
    const w = Math.max(4, Math.round(lf.w * rng.range(0.55, 0.8))), h = Math.max(4, Math.round(lf.h * rng.range(0.55, 0.8)));
    const x = lf.x + rng.int(1, Math.max(1, lf.w - w - 1)), y = lf.y + rng.int(1, Math.max(1, lf.h - h - 1));
    const id = `sala_${i + 1}`;
    rooms.push({ id, x, y, w, h });
    ops.push({ op: "room", id, name: `Sala ${i + 1}`, x, y, w, h, floor: rng.chance(0.2) ? "pedra_lajota" : floor, wall });
  });
  // corredores: liga cada sala à mais próxima já conectada
  const connected = [rooms[0]];
  for (const r of rooms.slice(1)) {
    let best = null, bd = 1e9;
    for (const c of connected) { const d = Math.hypot(r.x + r.w / 2 - (c.x + c.w / 2), r.y + r.h / 2 - (c.y + c.h / 2)); if (d < bd) { bd = d; best = c; } }
    ops.push({ op: "corridor", from: best.id, to: r.id, width: 1, floor, wall, door: rng.pick(["porta", "porta", "arco", "porta_ferro"]) });
    connected.push(r);
  }
  rooms.forEach((r, i) => ops.push({ op: "furnish", room: r.id, theme: i === 0 ? "deposito" : pal[(i - 1) % pal.length] }));
  ops.push({ op: "ambient", enabled: true, brightness: 0.15 });
  return ops;
}

function genCave({ doc, rng, area, style = "rocha_cinza", floor = "pedra_caverna" }) {
  const box = area || [1, 1, doc.width - 2, doc.height - 2];
  const ops = [{ op: "cave_generate", area: box, density: 0.45, seed: rng.int(1, 1e9), fill: "all" }];
  ops.push({ op: "cave", style, floor, shape: { circle: [-5, -5, 0.1] } });
  const cells = Array.isArray(box) ? box[2] * box[3] : (box.x1 - box.x0) * (box.y1 - box.y0);
  ops.push({ op: "scatter", assets: ["fogueira"], area: box, count: 1, avoid_rooms: false, spacing: 2 });
  ops.push({ op: "scatter", assets: ["cristais"], area: box, count: Math.max(3, Math.round(cells / 110)), avoid_rooms: false, spacing: 6 });
  ops.push({ op: "scatter", assets: ["estalagmite", "pedra", "pedra_pequena", "estalagmites", "escombros"], area: box, density: 0.12, avoid_rooms: false });
  ops.push({ op: "scatter", assets: ["cogumelos", "poca", "ossos"], area: box, density: 0.05, avoid_rooms: false });
  ops.push({ op: "ambient", enabled: true, brightness: 0.5, color: "#1a2030" });
  return ops;
}

function genForest({ doc, rng, area, path = true }) {
  const box = area || [0, 0, doc.width, doc.height];
  const ops = [{ op: "terrain", texture: "grama", fill: true }, { op: "terrain_noise", texture: "folhas", cover: 0.35, scale: 5, area: box }, { op: "terrain_noise", texture: "terra", cover: 0.15, scale: 4, area: box }];
  if (path) {
    const y0 = box[1] + box[3] * rng.range(0.3, 0.7);
    const pts = []; for (let i = 0; i <= 6; i++) pts.push([box[0] + (box[2] * i) / 6, y0 + rng.range(-2.5, 2.5)]);
    ops.push({ op: "path", style: "trilha", points: pts, width: 1.4 });
  }
  ops.push({ op: "scatter", assets: ["arvore_carvalho", "arvore_betula", "arvore_pinheiro", "arvore_carvalho"], area: box, density: 0.55, spacing: 0.75 });
  ops.push({ op: "scatter", assets: ["arbusto", "arbusto", "arbusto_flores", "samambaia", "tronco_caido", "toco", "pedra"], area: box, density: 0.25 });
  ops.push({ op: "scatter", assets: ["grama_alta", "flores", "cogumelos"], area: box, density: 0.25 });
  ops.push({ op: "ambient", enabled: false });
  return ops;
}

function genVillage({ doc, rng, area }) {
  const ops = [{ op: "terrain", texture: "grama", fill: true }, { op: "terrain_noise", texture: "terra", cover: 0.15, scale: 4 }];
  const W = doc.width, H = doc.height;
  const ry = Math.round(H / 2);
  ops.push({ op: "path", style: "estrada_terra", points: [[0, ry + 0.5], [W * 0.3, ry - 0.5], [W * 0.6, ry + 1], [W, ry]], width: 2.4 });
  const houses = [];
  let x = 2;
  while (x < W - 8) {
    for (const side of [-1, 1]) {
      if (rng.chance(0.25)) continue;
      const w = rng.int(5, 7), h = rng.int(4, 6);
      const y = side < 0 ? ry - 2.5 - h - rng.int(0, 2) : ry + 3 + rng.int(0, 2);
      if (y < 1 || y + h > H - 1) continue;
      const id = `casa_${houses.length + 1}`;
      houses.push(id);
      ops.push({ op: "room", id, name: `Casa ${houses.length}`, x, y, w, h, floor: "tabuas", wall: rng.pick(["enxaimel", "madeira", "pedra"]) });
      ops.push({ op: "door", room: id, side: side < 0 ? "s" : "n", type: "porta" });
      ops.push({ op: "door", room: id, side: rng.pick(["e", "w"]), type: "janela" });
      ops.push({ op: "furnish", room: id, theme: rng.pick(["quarto", "cozinha", "loja", "taverna", "ferraria"]), lights: false });
      ops.push({ op: "roof", room: id, type: rng.pick(["quatro_aguas", "duas_aguas"]), style: rng.pick(["telha", "palha", "ardosia", "madeira"]), chimney: rng.chance(0.5) });
    }
    x += rng.int(8, 10);
  }
  ops.push({ op: "object", asset: "poco", x: W / 2, y: ry + 0.5 });
  ops.push({ op: "objects", assets: ["barraca_mercado", "banca_frutas"], area: [W / 2 - 5, ry - 2, 10, 4], count: 3, arrange: "random" });
  ops.push({ op: "scatter", assets: ["arvore_carvalho", "arvore_outono", "arbusto", "arbusto_flores", "flores", "grama_alta"], density: 0.18 });
  ops.push({ op: "ambient", enabled: false });
  return ops;
}

export { FURNISH, GENERATORS };
