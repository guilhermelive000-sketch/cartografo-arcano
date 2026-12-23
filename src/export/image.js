// Exportação da imagem do mapa (PNG/JPG/WebP), em blocos para mapas enormes.
import { renderRegion } from "../render/renderer.js";
import { ensureTextures } from "../render/textures.js";
import { TEX, WALL_STYLES, ROOF_STYLES } from "../texgen/index.js";
import { PATH_STYLES } from "../render/paths.js";

export function texturesUsed(L) {
  const ids = new Set(["_caustics"]);
  if (L.terrain.enabled) for (const ly of L.terrain.layers) ids.add(ly.tex);
  for (const b of L.buildings) { if (b.floor && b.floor !== "none") ids.add(b.floor); if (b.wall && b.wall !== "none") ids.add(WALL_STYLES[b.wall]?.tex || "w_pedra"); }
  for (const w of L.walls) ids.add(WALL_STYLES[w.style]?.tex || "w_pedra");
  for (const p of L.portals) ids.add("w_pedra");
  for (const p of L.patterns) ids.add(p.tex);
  for (const p of L.paths) { const st = PATH_STYLES[p.style]; if (st?.tex) ids.add(p.tex || st.tex); }
  for (const r of L.roofs) ids.add(ROOF_STYLES[r.style]?.tex || "r_telha");
  if (L.cave.dug || L.cave.filled) { ids.add(L.cave.floor || "pedra_caverna"); ids.add(L.cave.style || "rocha_cinza"); }
  return [...ids].filter((id) => TEX[id]);
}

const MAX_SIDE = 16384;
const MAX_PIXELS = 120e6;

export function exportFeasibility(doc, ppc) {
  const W = Math.round(doc.width * ppc), H = Math.round(doc.height * ppc);
  return { W, H, pixels: W * H, single: W <= MAX_SIDE && H <= MAX_SIDE && W * H <= MAX_PIXELS };
}

// Renderiza o andar inteiro num canvas (cabe na memória)
export async function renderFull(doc, L, ppc, flags, onProgress = () => {}) {
  onProgress(0.05, "Preparando texturas…");
  await ensureTextures(texturesUsed(L), ppc, true);
  await ensureTextures(["_macro"], 4, false);
  const W = Math.round(doc.width * ppc), H = Math.round(doc.height * ppc);
  const out = new OffscreenCanvas(W, H);
  const octx = out.getContext("2d");
  // renderiza em faixas para manter o uso de memória dos filtros baixo e dar progresso
  const tileCells = Math.max(2, Math.floor(2048 / ppc));
  const margin = Math.max(1, Math.ceil(96 / ppc));
  const tiles = [];
  for (let y = 0; y < doc.height; y += tileCells) for (let x = 0; x < doc.width; x += tileCells) tiles.push({ x0: x, y0: y, x1: Math.min(doc.width, x + tileCells), y1: Math.min(doc.height, y + tileCells) });
  let work = null;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    const big = { x0: t.x0 - margin, y0: t.y0 - margin, x1: t.x1 + margin, y1: t.y1 + margin };
    const bw = Math.ceil((big.x1 - big.x0) * ppc), bh = Math.ceil((big.y1 - big.y0) * ppc);
    if (!work || work.width < bw || work.height < bh) work = new OffscreenCanvas(bw, bh);
    const wctx = work.getContext("2d");
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.clearRect(0, 0, work.width, work.height);
    renderRegion(wctx, big, ppc, { doc, level: L, forExport: true, ...flags });
    const sx = Math.round(margin * ppc), sy = Math.round(margin * ppc);
    const dx = Math.round(t.x0 * ppc), dy = Math.round(t.y0 * ppc);
    const dw = Math.round(t.x1 * ppc) - dx, dh = Math.round(t.y1 * ppc) - dy;
    octx.drawImage(work, sx, sy, dw, dh, dx, dy, dw, dh);
    onProgress(0.1 + (0.8 * (i + 1)) / tiles.length, `Desenhando… ${Math.round(((i + 1) / tiles.length) * 100)}%`);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

export async function encodeCanvas(canvas, format = "png", quality = 0.92) {
  const type = format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
  const blob = await canvas.convertToBlob({ type, quality });
  return new Uint8Array(await blob.arrayBuffer());
}

// Exportação PNG gigante: faixas horizontais enviadas ao processo principal (zlib em streaming)
export async function exportHugePNG(doc, L, ppc, flags, path, onProgress = () => {}) {
  onProgress(0.05, "Preparando texturas…");
  await ensureTextures(texturesUsed(L), ppc, true);
  const W = Math.round(doc.width * ppc), H = Math.round(doc.height * ppc);
  const bandCells = Math.max(1, Math.floor(1024 / ppc));
  const margin = Math.max(1, Math.ceil(96 / ppc));
  const job = await window.api.pngStart(path, W, H);
  const colCells = Math.max(1, Math.floor(4096 / ppc));
  for (let y = 0; y < doc.height; y += bandCells) {
    const y1 = Math.min(doc.height, y + bandCells);
    const bandH = Math.round(y1 * ppc) - Math.round(y * ppc);
    const band = new OffscreenCanvas(W, bandH);
    const bctx = band.getContext("2d");
    for (let x = 0; x < doc.width; x += colCells) {
      const x1 = Math.min(doc.width, x + colCells);
      const big = { x0: x - margin, y0: y - margin, x1: x1 + margin, y1: y1 + margin };
      const work = new OffscreenCanvas(Math.ceil((big.x1 - big.x0) * ppc), Math.ceil((big.y1 - big.y0) * ppc));
      renderRegion(work.getContext("2d"), big, ppc, { doc, level: L, forExport: true, ...flags });
      const dx = Math.round(x * ppc), dw = Math.round(x1 * ppc) - dx;
      bctx.drawImage(work, Math.round(margin * ppc), Math.round(margin * ppc), dw, bandH, dx, 0, dw, bandH);
    }
    const data = bctx.getImageData(0, 0, W, bandH).data;
    await window.api.pngRows(job, data);
    onProgress(0.1 + (0.85 * y1) / doc.height, `Desenhando… ${Math.round((y1 / doc.height) * 100)}%`);
  }
  await window.api.pngEnd(job);
}
