// Registro de todas as texturas procedurais.
import { Tex, finalize, makePerlin, mulberry32 } from "./kit.js";
import { FLOORS } from "./floors.js";
import { TERRAIN } from "./terrain.js";
import { WALLS, ROOFS } from "./walls.js";
import { ROCKS, EXTRA_PATTERNS, causticsImage, macroImage } from "./misc.js";
import { hashStr } from "../core/rng.js";

export const GEN_VERSION = 6;
export const TEX = {};
const reg = (group, kind, prefix = "") => { for (const [id, d] of Object.entries(group)) TEX[prefix + id] = { ...d, id: prefix + id, style: id, kind }; };
reg(FLOORS, "floor");
reg(TERRAIN, "terrain");
reg(WALLS, "wall", "w_");
reg(ROOFS, "roof", "r_");
reg(ROCKS, "rock");
reg(EXTRA_PATTERNS, "pattern");
TEX._caustics = { id: "_caustics", kind: "special", cells: 4, color: "#ffffff" };
TEX._macro = { id: "_macro", kind: "special", cells: 16, color: "#808080" };

// Estilos de parede e telhado (id do estilo -> textura)
export const WALL_STYLES = Object.fromEntries(Object.entries(WALLS).map(([id, d]) => [id, { id, name: d.name, thick: d.thick, outline: d.outline, color: d.color, tex: "w_" + id }]));
export const ROOF_STYLES = Object.fromEntries(Object.entries(ROOFS).map(([id, d]) => [id, { id, name: d.name, color: d.color, tex: "r_" + id }]));
export const ROCK_STYLES = ROCKS;

export const texList = (kind) => Object.values(TEX).filter((t) => t.kind === kind);
// Texturas que servem de piso/padrão (qualquer superfície plana)
export const surfaceList = () => Object.values(TEX).filter((t) => ["floor", "terrain", "pattern", "rock"].includes(t.kind));

export function texDims(id, res) {
  const d = TEX[id];
  if (!d) return [res, res];
  if (d.kind === "wall") return [Math.round(2 * res), Math.max(2, Math.round(d.thick * res))];
  const c = d.cells || 4;
  return [Math.round(c * res), Math.round(c * res)];
}

export function generateTexture(id, res) {
  if (id === "_caustics") return causticsImage(Math.round(4 * res), makePerlin(5));
  if (id === "_macro") return macroImage(Math.round(16 * res), makePerlin(9));
  const d = TEX[id];
  if (!d) throw new Error("Textura desconhecida: " + id);
  const [w, h] = texDims(id, res);
  const t = new Tex(w, h);
  const seed = hashStr(id);
  const P = makePerlin(seed);
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const opts = d.gen(t, P, rnd, res) || {};
  return new ImageData(finalize(t, opts), w, h);
}
