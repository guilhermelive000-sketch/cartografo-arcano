// Universal VTT (.dd2vtt): imagem + paredes + portas + luzes, igual ao Dungeondraft.
// No Foundry: módulo "Universal Battlemap Importer" → Importar cena.
import { wallPieces, caveGeometry } from "../render/geometry.js";
import { PORTAL_KINDS } from "../render/portals.js";
import { objectCorners } from "../render/objects.js";
import { ASSETS } from "../assets/index.js";
import { simplify } from "../core/geom.js";

const P = (x, y) => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 });
const argb = (hex) => "ff" + String(hex || "#ffffff").replace("#", "").toLowerCase().padStart(6, "0").slice(0, 6);

export function buildWalls(L, doc) {
  const seen = new Set();
  const key = (a, b) => { const k1 = `${a[0].toFixed(2)},${a[1].toFixed(2)}`, k2 = `${b[0].toFixed(2)},${b[1].toFixed(2)}`; return k1 < k2 ? k1 + "|" + k2 : k2 + "|" + k1; };
  const lines = [];
  for (const pc of wallPieces(L)) {
    const pts = pc.closed ? [...pc.pts, pc.pts[0]] : pc.pts;
    let cur = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-4) continue;
      const k = key(a, b);
      if (seen.has(k)) { if (cur.length > 1) lines.push(cur); cur = []; continue; }
      seen.add(k);
      if (!cur.length) cur.push(P(a[0], a[1]));
      cur.push(P(b[0], b[1]));
    }
    if (cur.length > 1) lines.push(cur);
  }
  const cave = caveGeometry(L);
  if (cave) {
    const clampP = (q) => P(Math.max(-0.25, Math.min(doc.width + 0.25, q[0])), Math.max(-0.25, Math.min(doc.height + 0.25, q[1])));
    for (const r of cave.carvedRings) {
      const s = simplify(r, 0.06, true);
      if (s.length < 3) continue;
      lines.push([...s, s[0]].map(clampP));
    }
  }
  return lines;
}

export function buildPortals(L) {
  const out = [];
  for (const p of L.portals) {
    const k = PORTAL_KINDS[p.kind];
    if (!k || k.open) continue;
    const a = ((p.angle || 0) * Math.PI) / 180, hw = (p.width || k.width) / 2;
    out.push({
      position: P(p.x, p.y),
      bounds: [P(p.x - Math.cos(a) * hw, p.y - Math.sin(a) * hw), P(p.x + Math.cos(a) * hw, p.y + Math.sin(a) * hw)],
      rotation: Math.round(a * 1e5) / 1e5,
      closed: true,
      freestanding: !!p.free,
    });
  }
  return out;
}

export function buildLights(L) {
  return L.lights.filter((l) => !l.off).map((l) => ({
    position: P(l.x, l.y),
    range: Math.round((l.radius || 4) * 100) / 100,
    intensity: Math.round((l.intensity ?? 1) * 100) / 100,
    color: argb(l.color),
    shadows: l.shadows !== false,
  }));
}

export function buildObjectsLOS(L) {
  const out = [];
  for (const o of L.objects) {
    const a = ASSETS[o.asset];
    if (!a?.blocks) continue;
    const c = objectCorners(o).map((q) => P(q[0], q[1]));
    out.push([...c, c[0]]);
  }
  return out;
}

function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function buildUVTT(doc, L, ppc, imageBytes, { lighting = true } = {}) {
  const amb = L.ambient || {};
  const b = Math.max(0, Math.min(1, amb.brightness ?? 1));
  const base = String(amb.color || "#1c2033").replace("#", "");
  const n = parseInt(base, 16);
  const mixc = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * b).toString(16).padStart(2, "0")).join("");
  const data = {
    format: 0.3,
    resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: doc.width, y: doc.height }, pixels_per_grid: ppc },
    line_of_sight: buildWalls(L, doc),
    objects_line_of_sight: buildObjectsLOS(L),
    portals: buildPortals(L),
    environment: { baked_lighting: !!lighting && !!amb.enabled, ambient_light: "ff" + (amb.enabled ? mixc : "ffffff") },
    lights: buildLights(L),
    image: toB64(imageBytes),
    software: "Cartógrafo Arcano",
  };
  return JSON.stringify(data);
}
