// Registro de todos os objetos (assets) + assets personalizados do usuário.
import { FURNITURE } from "./furniture.js";
import { DUNGEON } from "./dungeon.js";
import { NATURE } from "./nature.js";
import { CAVE, VILLAGE, LIGHTS } from "./village.js";

export const CATEGORIES = [
  { id: "moveis", name: "Móveis e interiores" },
  { id: "masmorra", name: "Masmorra e templo" },
  { id: "caverna", name: "Caverna e mina" },
  { id: "natureza", name: "Natureza" },
  { id: "vila", name: "Vila e cidade" },
  { id: "luz", name: "Iluminação" },
  { id: "custom", name: "Meus assets" },
];

const DEFAULTS = { variants: 1, layer: 200, shadow: 1, colorable: false, light: null, blocks: false, wallAlign: false, tags: [] };
export const ASSETS = {};
for (const list of [FURNITURE, DUNGEON, NATURE, CAVE, VILLAGE, LIGHTS]) for (const a of list) ASSETS[a.id] = { ...DEFAULTS, ...a };

export function assetSize(id) { return ASSETS[id]?.size || [1, 1]; }
export const assetList = (cat) => Object.values(ASSETS).filter((a) => !cat || a.cat === cat);

// Assets do usuário (PNG/WebP/JPG/SVG): ppc = pixels por célula da imagem original (Dungeondraft usa 256)
export function registerCustomAsset({ id, name, img, ppc = 256, folder = "" }) {
  const w = Math.max(0.2, img.width / ppc), h = Math.max(0.2, img.height / ppc);
  ASSETS[id] = {
    ...DEFAULTS, id, name, cat: "custom", tags: [folder].filter(Boolean), size: [w, h], custom: true, img, shadow: 0.8,
    draw: (k, W, H) => { k.c.drawImage(img, -W / 2, -H / 2, W, H); },
  };
  return ASSETS[id];
}
export function removeCustomAssets() { for (const id of Object.keys(ASSETS)) if (ASSETS[id].custom) delete ASSETS[id]; }

// Catálogo resumido (para a IA)
export function catalogText() {
  const out = [];
  for (const cat of CATEGORIES) {
    const items = assetList(cat.id);
    if (!items.length) continue;
    out.push(`## ${cat.name}`);
    out.push(items.map((a) => `${a.id} (${a.size[0]}x${a.size[1]}${a.wallAlign ? ", encostar na parede" : ""}${a.light ? ", emite luz" : ""}${a.colorable ? ", cor ajustável" : ""})`).join("; "));
  }
  return out.join("\n");
}
