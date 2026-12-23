// Natureza: árvores, arbustos, pedras, plantas, acampamento.
import { OUT, LW, sh, rgba, mix } from "./kit.js";

const PAL = {
  carvalho: ["#4f7a2e", "#7aa64a", "#2c4a1a"],
  pinheiro: ["#2f5a3a", "#4f8a5a", "#173323"],
  outono: ["#b8612a", "#e09a45", "#6e2f14"],
  betula: ["#6d9a3a", "#a3c95c", "#3d5e1f"],
  arbusto: ["#4a7230", "#6f9c45", "#27401a"],
};

function trunkHint(k, x, y, r) {
  k.circ(x, y, r).fs(k.sphere(x, y, r, "#5a3d24", 1.2, 0.6), OUT, 0.02);
}

function pine(k, R) {
  const c = k.c;
  const layers = 5;
  for (let L = 0; L < layers; L++) {
    const r = R * (1 - L * 0.17);
    const n = 9 + (L % 2);
    const pts = [];
    const rot = k.rnd(0, 6.28);
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i / (n * 2)) * Math.PI * 2;
      const rr = i % 2 ? r * 0.72 : r * (0.95 + k.rnd(-0.06, 0.06));
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    const [b, l, d] = PAL.pinheiro;
    const shadeK = 0.75 + L * 0.1;
    k.poly(pts).fill(k.rad(0, 0, 0, r, [[0, sh(l, shadeK + 0.1)], [0.6, sh(b, shadeK)], [1, sh(d, shadeK)]], -r * 0.35, -r * 0.35));
    if (L === 0) k.stroke(OUT, LW); else { c.globalAlpha = 0.5; k.stroke(sh(d, 0.5), LW * 0.6); c.globalAlpha = 1; }
  }
  k.circ(0, 0, R * 0.08).fill(sh(PAL.pinheiro[1], 1.1));
}

function deadTree(k, R) {
  const c = k.c;
  c.lineCap = "round";
  const branch = (x, y, a, len, wd, depth) => {
    const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
    c.strokeStyle = OUT; c.lineWidth = wd + 0.03; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
    c.strokeStyle = k.lin(x, y, nx, ny, [[0, "#6b5440"], [1, "#4a3828"]]); c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
    if (depth <= 0 || wd < 0.015) return;
    const nb = 2 + (k.r() < 0.4 ? 1 : 0);
    for (let i = 0; i < nb; i++) branch(nx, ny, a + k.rnd(-0.8, 0.8), len * k.rnd(0.55, 0.75), wd * 0.62, depth - 1);
  };
  const n = 4 + Math.floor(k.r() * 3);
  for (let i = 0; i < n; i++) branch(0, 0, (i / n) * Math.PI * 2 + k.rnd(-0.3, 0.3), R * k.rnd(0.35, 0.5), 0.09, 3);
  trunkHint(k, 0, 0, 0.16);
}

function bush(k, r, pal, flowers = null) {
  const lob = 5 + Math.floor(k.r() * 3);
  k.blob(0, 0, r, 0.25, 14).fill(sh(pal[2], 0.8)).stroke(OUT, LW);
  for (let i = 0; i < lob; i++) {
    const a = (i / lob) * 6.28 + k.rnd(-0.3, 0.3), d = r * k.rnd(0.25, 0.45), lr = r * k.rnd(0.45, 0.6);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    k.blob(x, y, lr, 0.25, 10).fill(k.rad(x, y, 0, lr, [[0, pal[1]], [0.6, pal[0]], [1, pal[2]]], x - lr * 0.4, y - lr * 0.4));
  }
  const c = k.c; c.save(); k.blob(0, 0, r * 0.95, 0.2, 12); c.clip();
  for (let i = 0; i < 60; i++) { const a = k.rnd(0, 6.28), d = r * Math.sqrt(k.r()); const x = Math.cos(a) * d, y = Math.sin(a) * d; c.globalAlpha = 0.5; c.fillStyle = (x + y) < 0 ? pal[1] : pal[2]; c.beginPath(); c.ellipse(x, y, r * 0.1, r * 0.06, k.rnd(0, 6.28), 0, 6.28); c.fill(); }
  c.globalAlpha = 1;
  if (flowers) for (let i = 0; i < 14; i++) { const a = k.rnd(0, 6.28), d = r * Math.sqrt(k.r()) * 0.9; k.circ(Math.cos(a) * d, Math.sin(a) * d, r * 0.07).fs(flowers, sh(flowers, 0.5), 0.006); }
  c.restore();
}

export const NATURE = [
  { id: "arvore_carvalho", name: "Árvore (carvalho)", cat: "natureza", tags: ["floresta", "árvore"], size: [3, 3], layer: 700, variants: 5, shadow: 1.4, blocks: false, draw: (k, w) => { k.canopy(0, 0, w / 2 - 0.12, PAL.carvalho, { lobes: 9, leafDots: 340 }); } },
  { id: "arvore_grande", name: "Árvore grande", cat: "natureza", tags: ["floresta", "árvore"], size: [4.5, 4.5], layer: 700, variants: 3, shadow: 1.5, draw: (k, w) => { k.canopy(0, 0, w / 2 - 0.15, PAL.carvalho, { lobes: 12, leafDots: 600, irr: 0.32 }); } },
  { id: "arvore_pinheiro", name: "Pinheiro", cat: "natureza", tags: ["floresta", "árvore", "neve"], size: [2.6, 2.6], layer: 700, variants: 4, shadow: 1.3, draw: (k, w) => pine(k, w / 2 - 0.08) },
  { id: "arvore_outono", name: "Árvore de outono", cat: "natureza", tags: ["floresta", "árvore"], size: [3, 3], layer: 700, variants: 4, shadow: 1.4, draw: (k, w) => { k.canopy(0, 0, w / 2 - 0.12, PAL.outono, { lobes: 9, leafDots: 340 }); } },
  { id: "arvore_betula", name: "Árvore clara (bétula)", cat: "natureza", tags: ["floresta", "árvore"], size: [2.4, 2.4], layer: 700, variants: 4, shadow: 1.3, draw: (k, w) => { k.canopy(0, 0, w / 2 - 0.1, PAL.betula, { lobes: 8, leafDots: 260, irr: 0.35 }); } },
  { id: "arvore_morta", name: "Árvore morta", cat: "natureza", tags: ["floresta", "pântano", "sombrio"], size: [2.6, 2.6], layer: 700, variants: 4, shadow: 1.2, draw: (k, w) => deadTree(k, w / 2) },
  { id: "arbusto", name: "Arbusto", cat: "natureza", tags: ["floresta", "jardim"], size: [1.1, 1.1], variants: 5, shadow: 1, draw: (k, w) => bush(k, w / 2 - 0.06, PAL.arbusto) },
  { id: "arbusto_flores", name: "Arbusto florido", cat: "natureza", tags: ["jardim", "floresta"], size: [1.1, 1.1], variants: 4, shadow: 1, draw: (k, w) => bush(k, w / 2 - 0.06, PAL.arbusto, k.pick(["#f2e6f0", "#e88ac0", "#f5d34a", "#d94a4a", "#9a7ae0"])) },
  { id: "tronco_caido", name: "Tronco caído", cat: "natureza", tags: ["floresta"], size: [2.6, 0.8], variants: 2, blocks: false, draw: (k, w, h) => {
    k.rr(-w / 2 + 0.1, -0.28, w - 0.2, 0.56, 0.26).fs(k.lin(0, -0.28, 0, 0.28, [[0, "#7a5a3c"], [0.5, "#5e432b"], [1, "#3a2817"]]));
    const c = k.c; c.save(); k.rr(-w / 2 + 0.1, -0.28, w - 0.2, 0.56, 0.26); c.clip(); c.strokeStyle = rgba("#000", 0.35); c.lineWidth = 0.015;
    for (let i = 0; i < 6; i++) { const y = -0.2 + i * 0.08; c.beginPath(); c.moveTo(-w / 2, y); c.bezierCurveTo(-0.3, y + k.rnd(-0.04, 0.04), 0.3, y + k.rnd(-0.04, 0.04), w / 2, y); c.stroke(); }
    c.restore();
    k.ell(w / 2 - 0.12, 0, 0.1, 0.27).fs("#b08a5e", OUT, 0.02); k.ell(w / 2 - 0.12, 0, 0.05, 0.14).stroke("#7a5a3c", 0.01);
    k.speckle(-w / 2 + 0.2, -0.25, w - 0.5, 0.5, 18, "#5d7a2e", 0.03, 0.6);
  } },
  { id: "toco", name: "Toco de árvore", cat: "natureza", tags: ["floresta", "acampamento"], size: [0.9, 0.9], variants: 2, draw: (k) => {
    k.blob(0, 0, 0.4, 0.15, 12).fs("#4a3220");
    k.circ(0, 0, 0.32).fs(k.sphere(0, 0, 0.32, "#b8916a", 1.1, 0.8), OUT, 0.015);
    for (let r = 0.06; r < 0.3; r += 0.05) k.circ(0.01, 0.01, r).stroke(rgba("#6e4e30", 0.6), 0.01);
  } },
  { id: "grama_alta", name: "Tufo de grama alta", cat: "natureza", tags: ["campo", "floresta", "pântano"], size: [0.8, 0.8], variants: 4, shadow: 0.6, draw: (k) => {
    const c = k.c; c.lineCap = "round";
    for (let i = 0; i < 28; i++) { const a = k.rnd(0, 6.28), l = k.rnd(0.18, 0.36); c.strokeStyle = k.pick(["#5d8a32", "#76a043", "#4a6e28", "#8ab050"]); c.lineWidth = 0.025; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a + 0.3) * l * 0.6, Math.sin(a + 0.3) * l * 0.6, Math.cos(a) * l, Math.sin(a) * l); c.stroke(); }
  } },
  { id: "flores", name: "Flores", cat: "natureza", tags: ["campo", "jardim"], size: [0.8, 0.8], variants: 4, shadow: 0.4, draw: (k) => {
    const col = k.pick(["#e8d34a", "#e85a8a", "#f2f2f2", "#9a6ae8", "#e8743a"]);
    for (let i = 0; i < 9; i++) { const x = k.rnd(-0.3, 0.3), y = k.rnd(-0.3, 0.3); k.c.strokeStyle = "#4a7a2a"; k.c.lineWidth = 0.02; k.c.beginPath(); k.c.moveTo(0, 0.1); k.c.lineTo(x, y); k.c.stroke(); for (let p = 0; p < 5; p++) { const a = (p / 5) * 6.28; k.circ(x + Math.cos(a) * 0.035, y + Math.sin(a) * 0.035, 0.03).fill(col); } k.circ(x, y, 0.022).fill("#f2c94a"); }
  } },
  { id: "samambaia", name: "Samambaia", cat: "natureza", tags: ["floresta", "caverna", "pântano"], size: [1.1, 1.1], variants: 3, shadow: 0.8, draw: (k, w) => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + k.rnd(-0.2, 0.2), L = w / 2 - 0.05;
      const c = k.c; c.save(); c.rotate(a);
      c.strokeStyle = "#3d5e22"; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0, 0); c.lineTo(L, 0); c.stroke();
      for (let j = 1; j < 9; j++) { const x = (j / 9) * L, s = 0.1 * (1 - j / 10); for (const sy of [-1, 1]) k.ell(x, sy * s * 0.6, s * 0.7, s * 0.28, sy * 0.6).fill(j % 2 ? "#5f8f35" : "#4c7a2b"); }
      c.restore();
    }
  } },
  { id: "juncos", name: "Juncos (beira d'água)", cat: "natureza", tags: ["pântano", "rio", "lago"], size: [0.9, 0.9], variants: 3, shadow: 0.6, draw: (k) => {
    const c = k.c; c.lineCap = "round";
    for (let i = 0; i < 16; i++) { const x = k.rnd(-0.3, 0.3), y = k.rnd(-0.3, 0.3), a = k.rnd(-2.6, -0.5), l = k.rnd(0.2, 0.4); c.strokeStyle = k.pick(["#7a8a3a", "#5e7a2e", "#8a9a4a"]); c.lineWidth = 0.025; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); if (k.r() < 0.4) k.ell(x + Math.cos(a) * l, y + Math.sin(a) * l, 0.03, 0.07, a + 1.57).fill("#5a3a20"); }
  } },
  { id: "vitoria_regia", name: "Vitórias-régias", cat: "natureza", tags: ["lago", "pântano", "água"], size: [1.2, 1.2], variants: 3, shadow: 0.2, layer: 100, draw: (k) => {
    for (let i = 0; i < 4; i++) { const x = k.rnd(-0.35, 0.35), y = k.rnd(-0.35, 0.35), r = k.rnd(0.12, 0.2), a = k.rnd(0, 6.28); k.c.beginPath(); k.c.moveTo(x, y); k.c.arc(x, y, r, a + 0.35, a + 6.0); k.c.closePath(); k.fs(k.sphere(x, y, r, "#4f8a3a", 1.3, 0.7), "#1d3a14", 0.015); }
    if (k.r() < 0.6) { const x = k.rnd(-0.2, 0.2), y = k.rnd(-0.2, 0.2); for (let p = 0; p < 6; p++) { const a = (p / 6) * 6.28; k.ell(x + Math.cos(a) * 0.04, y + Math.sin(a) * 0.04, 0.05, 0.025, a).fill("#f2c6dc"); } k.circ(x, y, 0.025).fill("#f2d34a"); }
  } },
  { id: "pedra_pequena", name: "Pedra pequena", cat: "natureza", tags: ["rocha", "caverna", "campo"], size: [0.5, 0.5], variants: 4, draw: (k) => k.rock(0, 0, 0.2, k.pick(["#8a847a", "#7a746b", "#958e82"])) },
  { id: "pedra", name: "Pedra", cat: "natureza", tags: ["rocha", "caverna", "campo"], size: [1, 1], variants: 4, draw: (k) => k.rock(0, 0, 0.42, k.pick(["#8a847a", "#7a746b", "#958e82"]), 0.25) },
  { id: "rocha_grande", name: "Rocha grande", cat: "natureza", tags: ["rocha", "caverna", "montanha"], size: [2.2, 2.2], variants: 4, blocks: true, draw: (k, w) => { k.rock(0, 0, w / 2 - 0.12, k.pick(["#8a847a", "#7a746b", "#857f74"]), 0.28); k.rock(k.rnd(-0.4, 0.4), k.rnd(0.2, 0.6), 0.25, "#7a746b"); } },
  { id: "pedras_rio", name: "Pedras de travessia", cat: "natureza", tags: ["rio", "lago"], size: [1.6, 1.6], variants: 2, shadow: 0.6, draw: (k) => { for (let i = 0; i < 5; i++) { const x = -0.55 + i * 0.27 + k.rnd(-0.08, 0.08), y = -0.55 + i * 0.27 + k.rnd(-0.1, 0.1); k.blob(x, y, 0.14, 0.15, 9).fs(k.sphere(x, y, 0.14, "#8f8a82", 1.3, 0.6)); } } },
  { id: "fogueira", name: "Fogueira", cat: "natureza", tags: ["acampamento", "fogo", "luz"], size: [1.1, 1.1], light: { radius: 6, color: "#ff9a40", intensity: 1 }, draw: (k) => {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; k.rock(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.1, "#7a746b", 0.2); }
    k.circ(0, 0, 0.3).fill("#1d1410");
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 3.14 + 0.4; k.c.save(); k.c.rotate(a); k.rr(-0.3, -0.05, 0.6, 0.1, 0.04).fs("#5a3a20", OUT, 0.012); k.c.restore(); }
    k.flame(0, 0, 0.2);
  } },
  { id: "tenda", name: "Barraca de acampamento", cat: "natureza", tags: ["acampamento", "exército"], size: [2.2, 2.4], colorable: "#8a7a5a", draw: (k, w, h) => {
    const col = k.tint("#8a7a5a");
    k.poly([[-w / 2 + 0.1, -h / 2 + 0.15], [0, -h / 2 + 0.15], [0, h / 2 - 0.15], [-w / 2 + 0.1, h / 2 - 0.15]]).fs(k.lin(-w / 2, 0, 0, 0, [[0, sh(col, 0.8)], [1, sh(col, 1.15)]]));
    k.poly([[0, -h / 2 + 0.15], [w / 2 - 0.1, -h / 2 + 0.15], [w / 2 - 0.1, h / 2 - 0.15], [0, h / 2 - 0.15]]).fs(k.lin(0, 0, w / 2, 0, [[0, sh(col, 0.85)], [1, sh(col, 0.6)]]));
    k.line(0, -h / 2 + 0.05, 0, h / 2 - 0.05, "#4a3220", 0.05);
    k.poly([[-0.25, h / 2 - 0.15], [0.25, h / 2 - 0.15], [0, h / 2 - 0.6]]).fs("#2a2118");
    for (const [x, y] of [[-w / 2 + 0.1, -h / 2 + 0.15], [w / 2 - 0.1, -h / 2 + 0.15], [-w / 2 + 0.1, h / 2 - 0.15], [w / 2 - 0.1, h / 2 - 0.15]]) k.line(x, y, x * 1.12, y * 1.1, "#c2b08a", 0.012);
  } },
  { id: "saco_dormir", name: "Saco de dormir", cat: "natureza", tags: ["acampamento"], size: [0.8, 2], colorable: "#5a6e3a", draw: (k, w, h) => {
    const col = k.tint("#5a6e3a");
    k.rr(-w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1, 0.25).fs(k.lit(col, -0.4, -1, 0.8, 2));
    k.rr(-w / 2 + 0.12, -h / 2 + 0.12, w - 0.24, 0.35, 0.12).fs("#d8cfb6");
    for (let i = 0; i < 4; i++) k.line(-w / 2 + 0.08, -0.2 + i * 0.3, w / 2 - 0.08, -0.2 + i * 0.3, sh(col, 0.6), 0.015);
  } },
  { id: "pilha_feno", name: "Fardo de feno", cat: "natureza", tags: ["fazenda", "estábulo"], size: [1.4, 0.9], variants: 2, draw: (k, w, h) => {
    k.rr(-w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1, 0.08).fs(k.lit("#c4a45a", -0.7, -0.4, 1.4, 0.8));
    const c = k.c; c.save(); k.rr(-w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1, 0.08); c.clip(); c.lineCap = "round";
    for (let i = 0; i < 70; i++) { const x = k.rnd(-0.65, 0.65), y = k.rnd(-0.4, 0.4), a = k.rnd(-0.4, 0.4); c.strokeStyle = k.pick(["#a8893f", "#dcc27a", "#8a7030"]); c.lineWidth = 0.012; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15); c.stroke(); }
    c.restore();
    k.line(-0.3, -h / 2 + 0.05, -0.3, h / 2 - 0.05, "#6e4a1e", 0.025); k.line(0.3, -h / 2 + 0.05, 0.3, h / 2 - 0.05, "#6e4a1e", 0.025);
  } },
  { id: "espantalho", name: "Espantalho", cat: "natureza", tags: ["fazenda", "campo"], size: [1.2, 0.8], draw: (k) => {
    k.line(-0.55, 0, 0.55, 0, "#5a3a20", 0.06);
    k.rr(-0.45, -0.15, 0.9, 0.3, 0.08).fs("#6a5a8a"); k.speckle(-0.45, -0.15, 0.9, 0.3, 8, "#c4a45a", 0.02, 0.8);
    k.circ(0, 0, 0.16).fs("#d8c48a", OUT, 0.02); k.circ(0, 0, 0.22).stroke("#5a4a2a", 0.05);
  } },
];
