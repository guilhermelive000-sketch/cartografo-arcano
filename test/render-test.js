import { createDoc, ensureMask } from "../src/core/doc.js";
import { MASK_RES } from "../src/core/mask.js";
import { renderRegion } from "../src/render/renderer.js";
import { ensureTextures } from "../src/render/textures.js";
import { setAssetSizeFn } from "../src/core/ops.js";
import { assetSize, ASSETS } from "../src/assets/index.js";
import { rectRing, union } from "../src/core/geom.js";
import { TEX } from "../src/texgen/index.js";
setAssetSizeFn(assetSize);
let n = 0; const id = (p) => p + (++n);
const room = (x, y, w, h, floor, wall) => ({ id: id("b"), poly: [[rectRing(x, y, w, h)]], floor, wall });
const obj = (asset, x, y, rot = 0, extra = {}) => ({ id: id("o"), asset, x, y, rot, scale: 1, variant: n % 5, ...extra });

window.buildDungeon = () => {
  const doc = createDoc({ name: "Teste", width: 26, height: 16, kind: "masmorra" });
  const L = doc.levels[0];
  L.buildings.push(room(2, 2, 10, 7, "tabuas", "pedra"));
  L.buildings.push(room(12, 3, 6, 5, "pedra_lajota", "pedra"));
  L.buildings.push({ id: id("b"), poly: union([[rectRing(18, 4, 6, 3)]], [[rectRing(20, 7, 3, 7)]]), floor: "pedra_masmorra", wall: "pedra_escura" });
  L.buildings.push(room(3, 10, 8, 5, "xadrez", "marmore"));
  L.portals.push({ id: id("p"), kind: "porta", x: 12, y: 5.5, angle: 90, width: 1 });
  L.portals.push({ id: id("p"), kind: "porta_dupla", x: 7, y: 9, angle: 0, width: 2 });
  L.portals.push({ id: id("p"), kind: "arco", x: 18, y: 5.5, angle: 90, width: 1 });
  L.portals.push({ id: id("p"), kind: "janela", x: 5, y: 2, angle: 0, width: 1 });
  L.portals.push({ id: id("p"), kind: "grade", x: 21.5, y: 14, angle: 0, width: 1 });
  L.objects.push(obj("mesa_redonda", 5, 5), obj("cadeira", 5, 3.95, 0), obj("cadeira", 5, 6.05, 180), obj("cadeira", 3.95, 5, 270), obj("cadeira", 6.05, 5, 90));
  L.objects.push(obj("lareira", 9, 2.65, 0), obj("barril", 2.7, 8.3), obj("barril", 3.5, 8.3), obj("balcao", 9.5, 7.6, 0), obj("tapete", 7, 5.3, 90, {layer: 100, color: "#7a2a4a"}));
  L.objects.push(obj("estante", 15, 3.45, 0), obj("escrivaninha", 15, 6.9, 180), obj("livros", 13.2, 7.2), obj("caixote", 16.9, 6.9));
  L.objects.push(obj("altar", 7, 10.65, 0), obj("pilar_redondo", 4, 11.2), obj("pilar_redondo", 10, 11.2), obj("pilar_redondo", 4, 13.8), obj("pilar_redondo", 10, 13.8), obj("circulo_magico", 7, 12.8, 0, {layer:100}), obj("velas", 6, 11.2), obj("velas", 8, 11.2));
  L.objects.push(obj("ossos", 22, 10), obj("jaula", 21.5, 12.5), obj("tocha", 19, 4.35, 0), obj("sangue", 20.5, 9, 0, {layer:100}), obj("esqueleto", 23, 5.5, 90), obj("bau_tesouro", 23, 4.7));
  L.lights.push({ id: id("l"), x: 9, y: 3.4, radius: 6, intensity: 1, color: "#ff9d4a" });
  L.lights.push({ id: id("l"), x: 19, y: 4.6, radius: 5, intensity: 0.95, color: "#ffa04a" });
  L.lights.push({ id: id("l"), x: 7, y: 11.2, radius: 4, intensity: 0.8, color: "#ffc070" });
  L.lights.push({ id: id("l"), x: 7, y: 12.8, radius: 3, intensity: 0.5, color: "#a98aff" });
  L.lights.push({ id: id("l"), x: 15, y: 5.5, radius: 4, intensity: 0.8, color: "#ffcc80" });
  L.labels.push({ id: id("t"), x: 7, y: 1.2, text: "Taverna do Javali", size: 0.8, font: "serif" });
  // caverna à direita/baixo
  const dug = ensureMask(doc, L, "dug");
  for (let i = 0; i < 40; i++) dug.paint((13.5 + Math.sin(i * 0.3) * 1.5 + i * 0.05) * MASK_RES, (9.5 + i * 0.14) * MASK_RES, 1.1 * MASK_RES, { hardness: 0.7 });
  L.cave.fill = "band"; L.cave.band = 1.5;
  return doc;
};

window.buildOutdoor = () => {
  const doc = createDoc({ name: "Fora", width: 26, height: 16, kind: "exterior" });
  const L = doc.levels[0];
  const t1 = ensureMask(doc, L, 1); // terra
  for (let x = 0; x < 26; x += 0.3) t1.paint(x * MASK_RES, (8 + Math.sin(x * 0.4) * 1.5) * MASK_RES, 1.3 * MASK_RES, { hardness: 0.3, strength: 0.6 });
  const t3 = ensureMask(doc, L, 3); // areia
  const w = ensureMask(doc, L, "water");
  for (let i = 0; i < 30; i++) w.paint((19 + Math.cos(i) * 2) * MASK_RES, (3.5 + Math.sin(i * 1.3) * 1.2) * MASK_RES, 2.2 * MASK_RES, { hardness: 0.8 });
  for (let i = 0; i < 30; i++) t3.paint((19 + Math.cos(i) * 2) * MASK_RES, (3.5 + Math.sin(i * 1.3) * 1.2) * MASK_RES, 3.4 * MASK_RES, { hardness: 0.3, strength: 0.5 });
  L.buildings.push(room(3, 2, 7, 5, "tabuas", "enxaimel"));
  L.portals.push({ id: id("p"), kind: "porta", x: 6.5, y: 7, angle: 0, width: 1 });
  L.roofs.push({ id: id("r"), x: 12, y: 10, w: 6, h: 4, type: "quatro_aguas", style: "telha" });
  L.roofs.push({ id: id("r"), x: 2.6, y: 10.5, w: 4, h: 4, type: "duas_aguas", style: "palha", rot: 0 });
  L.roofs.push({ id: id("r"), x: 20, y: 10, w: 3, h: 3, type: "conico", style: "ardosia" });
  L.paths.push({ id: id("w"), style: "rio", points: [[0, 14], [5, 15.2], [9, 14.6], [12, 15.5]], width: 2 });
  L.paths.push({ id: id("w"), style: "cerca_madeira", points: [[11, 1], [11, 7], [16, 7]] });
  L.paths.push({ id: id("w"), style: "ponte", points: [[7, 13], [7, 17]], width: 1.6 });
  L.objects.push(obj("arvore_carvalho", 1.5, 1.5, 0, {layer:700}), obj("arvore_pinheiro", 24, 13, 0, {layer:700}), obj("arvore_outono", 16, 3, 0, {layer:700}), obj("arbusto", 13, 5), obj("arbusto_flores", 14, 6), obj("pedra", 23, 7), obj("fogueira", 22, 8.5), obj("tenda", 24, 9), obj("tronco_caido", 9, 8.6, 20), obj("barraca_mercado", 9, 12, 0, {layer:700}), obj("poco", 15.5, 8.5), obj("grama_alta", 1, 7), obj("juncos", 16.2, 3.2), obj("vitoria_regia", 19, 3.5, 0, {layer: 100}), obj("arvore_morta", 1.5, 12, 0, {layer: 700}), obj("carroca", 4, 8.5, 80));
  L.labels.push({ id: id("t"), x: 6.5, y: 0.8, text: "Vila Pedra Branca", size: 0.9, font: "serif", color: "#fff3d0" });
  return doc;
};

window.renderDoc = async (which, s, lighting) => {
  const doc = which === "out" ? buildOutdoor() : buildDungeon();
  const L = doc.levels[0];
  const ids = new Set(["_caustics", "_macro"]);
  for (const ly of L.terrain.layers) ids.add(ly.tex);
  for (const b of L.buildings) { ids.add(b.floor); ids.add("w_" + b.wall); }
  ids.add(L.cave.floor); ids.add(L.cave.style); ids.add("w_pedra"); ids.add("w_pedra_escura"); ids.add("w_marmore"); ids.add("w_enxaimel");
  ["r_telha","r_palha","r_ardosia","paralelepipedo","terra_estrada","cascalho","rocha","terra"].forEach(x => ids.add(x));
  const t0 = performance.now();
  await ensureTextures([...ids].filter(x => TEX[x] || x.startsWith("_")), s, true);
  await ensureTextures(["_macro"], 4, false);
  const t1 = performance.now();
  const cv = document.createElement("canvas"); cv.width = doc.width * s; cv.height = doc.height * s; document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  renderRegion(ctx, { x0: 0, y0: 0, x1: doc.width, y1: doc.height }, s, { doc, level: L, forExport: true, lighting, roofs: true, grid: true, editor: true });
  return { tex: Math.round(t1 - t0), render: Math.round(performance.now() - t1) };
};
import { caveGeometry } from "../src/render/geometry.js";
window.debugCave = () => {
  const doc = buildDungeon(); const L = doc.levels[0]; const g = caveGeometry(L);
  const s = 48; const cv = document.createElement("canvas"); cv.width = doc.width * s; cv.height = doc.height * s; document.body.appendChild(cv);
  const ctx = cv.getContext("2d"); ctx.fillStyle = "#222"; ctx.fillRect(0,0,cv.width,cv.height); ctx.setTransform(s,0,0,s,0,0);
  const draw = (rings, col, w) => { ctx.beginPath(); for (const r of rings) { r.forEach((q,i)=> i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.closePath(); } ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); };
  ctx.fillStyle = "rgba(255,0,0,0.3)"; ctx.fill(g.dugPath, "evenodd");
  draw(g.outerRings, "#0f0", 0.05); draw(g.carvedRings, "#ff0", 0.03);
  return { dug: g.dugRings.length, carved: g.carvedRings.length, outer: g.outerRings.length };
};
