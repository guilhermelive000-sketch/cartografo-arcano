// Documento do mapa: andares, camadas, máscaras e entidades.
import { Mask, MASK_RES, encodeMask, decodeMask } from "./mask.js";
import { uid } from "./rng.js";
import { bboxOfMulti, bboxOfPoints, growBox } from "./geom.js";

export const FORMAT = "cartografo-arcano";
export const FORMAT_VERSION = 1;

// Camadas no estilo Dungeondraft (número maior = desenhado por cima)
export const LAYERS = [
  { id: -200, name: "Abaixo da água", key: "Alt+1" },
  { id: -100, name: "Abaixo do piso", key: "Alt+4" },
  { id: 100, name: "Camada 1", key: "1" },
  { id: 200, name: "Camada 2", key: "2" },
  { id: 300, name: "Camada 3", key: "3" },
  { id: 400, name: "Camada 4", key: "4" },
  { id: 700, name: "Acima das paredes", key: "7" },
  { id: 900, name: "Acima dos telhados", key: "9" },
];
export const layerName = (id) => LAYERS.find((l) => l.id === id)?.name || `Camada ${id}`;

export const COLLECTIONS = ["buildings", "walls", "portals", "patterns", "paths", "objects", "lights", "roofs", "labels", "notes", "rooms"];

export const MAP_KINDS = {
  masmorra: { name: "Masmorra / construção", terrain: false, background: "#121110", base: "terra" },
  exterior: { name: "Exterior", terrain: true, background: "#2f3b22", base: "grama" },
  caverna: { name: "Caverna / mina", terrain: true, background: "#1a1714", base: "pedra_caverna", cave: true },
};

export function createLevel(doc, { name = "Térreo", kind = "masmorra" } = {}) {
  const k = MAP_KINDS[kind] || MAP_KINDS.masmorra;
  return {
    id: uid("L"),
    name,
    kind,
    background: k.background,
    terrain: {
      enabled: k.terrain,
      layers: [{ tex: k.base, mask: null }, { tex: kind === "exterior" ? "terra" : "lama", mask: null }, { tex: kind === "exterior" ? "folhas" : "cascalho", mask: null }, { tex: kind === "exterior" ? "areia" : "musgo", mask: null }],
    },
    cave: { dug: null, open: null, style: "rocha_cinza", floor: "pedra_caverna", filled: !!k.cave, fill: kind === "exterior" ? "band" : "all" },
    water: { mask: null, style: "lago" },
    ambient: { enabled: kind !== "exterior", brightness: kind === "exterior" ? 1 : kind === "caverna" ? 0.45 : 0.4, color: "#1c2033" },
    buildings: [], walls: [], portals: [], patterns: [], paths: [], objects: [], lights: [], roofs: [], labels: [], notes: [], rooms: [],
    trace: null,
  };
}

export function createDoc({ name = "Novo mapa", width = 30, height = 20, kind = "masmorra" } = {}) {
  const doc = {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: uid("M"),
    name,
    width: Math.max(4, Math.min(200, Math.round(width))),
    height: Math.max(4, Math.min(200, Math.round(height))),
    grid: { show: true, color: "#000000", opacity: 0.28, style: "solid", width: 1 },
    levels: [],
    meta: { created: new Date().toISOString(), modified: new Date().toISOString() },
  };
  doc.levels.push(createLevel(doc, { name: "Térreo", kind }));
  return doc;
}

export function ensureMask(doc, level, which) {
  const make = () => Mask.forMap(doc.width, doc.height);
  if (which === "dug") return level.cave.dug || (level.cave.dug = make());
  if (which === "open") return level.cave.open || (level.cave.open = make());
  if (which === "water") return level.water.mask || (level.water.mask = make());
  if (typeof which === "number") {
    const L = level.terrain.layers[which];
    return L.mask || (L.mask = make());
  }
  throw new Error("máscara desconhecida " + which);
}

// ---- Limites (para redesenhar só o necessário) ----
export function entityBounds(kind, e, assetSize) {
  switch (kind) {
    case "buildings": return growBox(bboxOfMulti(e.poly), 1.0);
    case "walls": return growBox(bboxOfPoints(e.points), 0.9);
    case "portals": { const r = (e.width || 1) * 0.75 + 0.6; return { x0: e.x - r, y0: e.y - r, x1: e.x + r, y1: e.y + r }; }
    case "patterns": return growBox(bboxOfMulti(e.poly), 0.4);
    case "paths": return growBox(bboxOfPoints(e.points), (e.width || 1) / 2 + 1.2);
    case "objects": {
      const sz = assetSize ? assetSize(e.asset) : [1, 1];
      const r = Math.hypot(sz[0], sz[1]) * 0.5 * (e.scale || 1) + 0.5;
      return { x0: e.x - r, y0: e.y - r, x1: e.x + r, y1: e.y + r };
    }
    case "lights": { const r = (e.radius || 4) + 0.5; return { x0: e.x - r, y0: e.y - r, x1: e.x + r, y1: e.y + r }; }
    case "roofs": { const r = Math.hypot(e.w, e.h) / 2 + 0.9; const cx = e.x + e.w / 2, cy = e.y + e.h / 2; return { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r }; }
    case "labels": { const w = Math.max(1, (e.text || "").length * (e.size || 1) * 0.36 + (e.size || 1)); const h = (e.size || 1) * 1.2; return { x0: e.x - w, y0: e.y - h, x1: e.x + w, y1: e.y + h }; }
    case "notes": return { x0: e.x - 1, y0: e.y - 1, x1: e.x + 1, y1: e.y + 1 };
    case "rooms": return e.rect ? { x0: e.rect[0], y0: e.rect[1], x1: e.rect[0] + e.rect[2], y1: e.rect[1] + e.rect[3] } : { x0: 0, y0: 0, x1: 0, y1: 0 };
  }
  return { x0: 0, y0: 0, x1: 0, y1: 0 };
}

// ---- Salvar / abrir ----
export async function serializeDoc(doc) {
  const out = { ...doc, meta: { ...doc.meta, modified: new Date().toISOString() }, levels: [] };
  for (const L of doc.levels) {
    const lv = { ...L };
    lv.terrain = { enabled: L.terrain.enabled, layers: [] };
    for (const layer of L.terrain.layers) lv.terrain.layers.push({ tex: layer.tex, mask: layer.mask ? await encodeMask(layer.mask) : null });
    lv.cave = { ...L.cave, dug: L.cave.dug ? await encodeMask(L.cave.dug) : null, open: L.cave.open ? await encodeMask(L.cave.open) : null };
    lv.water = { ...L.water, mask: L.water.mask ? await encodeMask(L.water.mask) : null };
    out.levels.push(lv);
  }
  return JSON.stringify(out);
}

export async function deserializeDoc(text) {
  const raw = typeof text === "string" ? JSON.parse(text) : text;
  if (!raw || raw.format !== FORMAT) throw new Error("Este arquivo não é um mapa do Cartógrafo Arcano.");
  const doc = { ...raw, levels: [] };
  doc.grid = { show: true, color: "#000000", opacity: 0.28, style: "solid", width: 1, ...(raw.grid || {}) };
  for (const lv of raw.levels || []) {
    const base = createLevel(doc, { name: lv.name, kind: lv.kind || "masmorra" });
    const L = { ...base, ...lv };
    L.terrain = { enabled: !!lv.terrain?.enabled, layers: [] };
    for (const layer of lv.terrain?.layers || []) L.terrain.layers.push({ tex: layer.tex, mask: layer.mask ? await decodeMask(layer.mask) : null });
    if (!L.terrain.layers.length) L.terrain.layers = base.terrain.layers;
    L.cave = { ...base.cave, ...(lv.cave || {}), dug: lv.cave?.dug ? await decodeMask(lv.cave.dug) : null, open: lv.cave?.open ? await decodeMask(lv.cave.open) : null };
    L.water = { ...base.water, ...(lv.water || {}), mask: lv.water?.mask ? await decodeMask(lv.water.mask) : null };
    L.ambient = { ...base.ambient, ...(lv.ambient || {}) };
    for (const c of COLLECTIONS) L[c] = Array.isArray(lv[c]) ? lv[c] : [];
    doc.levels.push(L);
  }
  if (!doc.levels.length) doc.levels.push(createLevel(doc, {}));
  return doc;
}

export function maskCells(rect) {
  return { x0: rect.x0 / MASK_RES, y0: rect.y0 / MASK_RES, x1: rect.x1 / MASK_RES, y1: rect.y1 / MASK_RES };
}

// Redimensiona o mapa (mantém o conteúdo; corta o que sair).
export function resizeDocMasks(doc, newW, newH, offX = 0, offY = 0) {
  const remap = (m) => {
    if (!m) return null;
    const n = Mask.forMap(newW, newH);
    for (let y = 0; y < n.h; y++) for (let x = 0; x < n.w; x++) {
      const sx = x - offX * MASK_RES, sy = y - offY * MASK_RES;
      if (sx >= 0 && sy >= 0 && sx < m.w && sy < m.h) n.data[y * n.w + x] = m.data[sy * m.w + sx];
    }
    return n;
  };
  for (const L of doc.levels) {
    for (const layer of L.terrain.layers) layer.mask = remap(layer.mask);
    L.cave.dug = remap(L.cave.dug); L.cave.open = remap(L.cave.open);
    L.water.mask = remap(L.water.mask);
  }
}
