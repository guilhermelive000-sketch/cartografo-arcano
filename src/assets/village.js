// Caverna/mina, vila/cidade e iluminação.
import { OUT, LW, sh, rgba } from "./kit.js";

function crystal(k, x, y, len, ang, col) {
  const c = k.c; c.save(); c.translate(x, y); c.rotate(ang);
  const w = len * 0.32;
  k.poly([[0, -w], [len * 0.8, -w * 0.8], [len, 0], [len * 0.8, w * 0.8], [0, w]]).fill(k.lin(0, -w, 0, w, [[0, sh(col, 1.6)], [0.5, col], [1, sh(col, 0.55)]])).stroke(sh(col, 0.35), 0.015);
  k.line(0, 0, len, 0, rgba("#ffffff", 0.5), 0.012);
  c.restore();
}
function stalag(k, x, y, r, col = "#7d7368") {
  k.blob(x, y, r, 0.2, 10).fill(k.rad(x, y, 0, r, [[0, sh(col, 1.45)], [0.35, sh(col, 1.1)], [0.75, col], [1, sh(col, 0.55)]], x - r * 0.25, y - r * 0.25)).stroke(OUT, LW * 0.8);
  k.circ(x - r * 0.18, y - r * 0.18, r * 0.12).fill(rgba("#fff", 0.35));
}

export const CAVE = [
  { id: "estalagmite", name: "Estalagmite", cat: "caverna", tags: ["caverna", "rocha"], size: [0.9, 0.9], variants: 4, blocks: true, draw: (k) => stalag(k, 0, 0, 0.38, k.pick(["#7d7368", "#6f675e", "#857a6c"])) },
  { id: "estalagmites", name: "Grupo de estalagmites", cat: "caverna", tags: ["caverna", "rocha"], size: [1.8, 1.8], variants: 3, blocks: true, draw: (k) => { const pts = [[0.2, 0.25, 0.42], [-0.35, -0.15, 0.32], [0.35, -0.4, 0.24], [-0.45, 0.45, 0.2], [0.55, 0.5, 0.16]]; for (const [x, y, r] of pts) stalag(k, x + k.rnd(-0.05, 0.05), y + k.rnd(-0.05, 0.05), r * k.rnd(0.85, 1.1), "#776d62"); } },
  { id: "cristais", name: "Cristais", cat: "caverna", tags: ["caverna", "mágico", "mina"], size: [1.2, 1.2], variants: 4, colorable: "#7a5cff", light: { radius: 3, color: "#9a85ff", intensity: 0.6 }, draw: (k) => {
    const col = k.tint("#7a5cff");
    k.blob(0, 0, 0.3, 0.2, 9).fs(k.sphere(0, 0, 0.3, "#5e564d", 1.2, 0.6));
    const n = 6 + Math.floor(k.r() * 3);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + k.rnd(-0.3, 0.3); crystal(k, Math.cos(a) * 0.08, Math.sin(a) * 0.08, k.rnd(0.3, 0.5), a, col); }
    crystal(k, 0, 0, 0.25, k.rnd(0, 6.28), col);
    k.glow(0, 0, 0.75, col, 0.35);
  } },
  { id: "cogumelo_gigante", name: "Cogumelo gigante", cat: "caverna", tags: ["caverna", "fungo", "floresta"], size: [1.6, 1.6], layer: 700, variants: 3, colorable: "#8a4ab0", light: { radius: 2.5, color: "#c48aff", intensity: 0.35 }, draw: (k, w) => {
    const col = k.tint("#8a4ab0"), R = w / 2 - 0.08;
    k.blob(0, 0, R, 0.08, 16).fs(k.sphere(0, 0, R, col, 1.35, 0.55));
    for (let i = 0; i < 9; i++) { const a = k.rnd(0, 6.28), d = R * Math.sqrt(k.r()) * 0.85; k.circ(Math.cos(a) * d, Math.sin(a) * d, k.rnd(0.04, 0.09)).fill(rgba("#ffffff", 0.55)); }
    k.glow(0, 0, R * 1.2, col, 0.18);
  } },
  { id: "cogumelos", name: "Cogumelos", cat: "caverna", tags: ["caverna", "floresta", "fungo"], size: [0.8, 0.8], variants: 4, shadow: 0.6, draw: (k) => {
    const col = k.pick(["#c45a3a", "#d8b48a", "#8a5ab0", "#d8d0c0"]);
    for (let i = 0; i < 5; i++) { const x = k.rnd(-0.25, 0.25), y = k.rnd(-0.25, 0.25), r = k.rnd(0.07, 0.13); k.circ(x, y, r).fs(k.sphere(x, y, r, col, 1.35, 0.6), OUT, 0.012); if (col === "#c45a3a") k.circ(x - r * 0.3, y - r * 0.2, r * 0.2).fill("#f2ead8"); }
  } },
  { id: "carrinho_mina", name: "Carrinho de mina", cat: "caverna", tags: ["mina"], size: [1, 1.4], draw: (k, w, h) => {
    k.rr(-w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1, 0.06).fs(k.lit("#5d6168", -0.5, -0.7, 1, 1.4));
    k.rr(-w / 2 + 0.13, -h / 2 + 0.13, w - 0.26, h - 0.26, 0.04).fill("#2a2826");
    for (let i = 0; i < 10; i++) { const x = k.rnd(-0.28, 0.28), y = k.rnd(-0.45, 0.45); k.rock(x, y, k.rnd(0.06, 0.11), k.pick(["#6e665c", "#7a6a50", "#5e574e"])); if (k.r() < 0.35) k.circ(x, y, 0.025).fill("#e8c44a"); }
    for (const y of [-0.3, 0.3]) for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) k.rr(x - 0.04, y - 0.1, 0.08, 0.2, 0.02).fs("#2a2c30");
  } },
  { id: "suporte_mina", name: "Escora de mina", cat: "caverna", tags: ["mina", "túnel"], size: [2, 0.5], layer: 700, draw: (k, w) => {
    k.wood(-w / 2 + 0.05, -0.12, w - 0.1, 0.24, { base: "#7a5a3a", dark: "#3e2a17", dir: "h", r: 0.03 });
    for (const x of [-w / 2 + 0.17, w / 2 - 0.17]) k.rr(x - 0.15, -0.2, 0.3, 0.4, 0.04).fs(k.lit("#6a4a2e", x - 0.15, -0.2, 0.3, 0.4));
  } },
  { id: "minerio", name: "Veio de minério", cat: "caverna", tags: ["mina", "decalque"], size: [1.2, 1.2], layer: 100, shadow: 0.3, variants: 3, colorable: "#e0b83a", draw: (k) => {
    const col = k.tint("#e0b83a");
    k.blob(0, 0, 0.5, 0.25, 11).fs(k.sphere(0, 0, 0.5, "#5a524a", 1.2, 0.6));
    for (let i = 0; i < 12; i++) { const x = k.rnd(-0.32, 0.32), y = k.rnd(-0.32, 0.32); k.blob(x, y, k.rnd(0.03, 0.07), 0.3, 6).fs(k.sphere(x, y, 0.06, col, 1.6, 0.6), sh(col, 0.4), 0.008); }
  } },
  { id: "ferramentas", name: "Picareta e pá", cat: "caverna", tags: ["mina", "oficina"], size: [1, 0.7], shadow: 0.6, draw: (k) => {
    k.line(-0.4, 0.2, 0.3, -0.15, "#7a5232", 0.05); k.c.beginPath(); k.c.moveTo(0.16, -0.32); k.c.quadraticCurveTo(0.36, -0.12, 0.42, 0.05); k.stroke("#7b8088", 0.06);
    k.line(-0.35, -0.2, 0.25, 0.18, "#7a5232", 0.045); k.rr(0.2, 0.1, 0.16, 0.18, 0.04).fs("#8a8f96");
  } },
  { id: "poca", name: "Poça d'água", cat: "caverna", tags: ["caverna", "chuva", "decalque"], size: [1.4, 1], layer: 100, shadow: 0, variants: 3, draw: (k, w, h) => {
    k.blob(0, 0, 0.45, 0.25, 12, 0).fill(rgba("#1f3a48", 0.7));
    k.c.save(); k.c.globalAlpha = 0.4; k.blob(-0.08, -0.06, 0.25, 0.2, 9).fill("#6a9ab0"); k.c.restore();
  } },
  { id: "ninho", name: "Ninho / covil", cat: "caverna", tags: ["covil", "monstro"], size: [1.8, 1.8], layer: 100, variants: 2, draw: (k, w) => {
    const R = w / 2 - 0.1;
    k.blob(0, 0, R, 0.15, 14).fs("#4a3a28");
    const c = k.c; c.lineCap = "round";
    for (let i = 0; i < 70; i++) { const a = k.rnd(0, 6.28), d = R * (0.55 + k.r() * 0.45), b = a + 1.57 + k.rnd(-0.5, 0.5); c.strokeStyle = k.pick(["#6e5434", "#8a6a40", "#5a4228"]); c.lineWidth = 0.03; c.beginPath(); c.moveTo(Math.cos(a) * d, Math.sin(a) * d); c.lineTo(Math.cos(a) * d + Math.cos(b) * 0.25, Math.sin(a) * d + Math.sin(b) * 0.25); c.stroke(); }
    for (let i = 0; i < 3; i++) { const x = k.rnd(-0.25, 0.25), y = k.rnd(-0.25, 0.25); k.ell(x, y, 0.12, 0.16, k.rnd(0, 3)).fs(k.sphere(x, y, 0.15, "#e2d8c0", 1.2, 0.7)); }
  } },
];

export const VILLAGE = [
  { id: "barraca_mercado", name: "Barraca de feira", cat: "vila", tags: ["mercado", "feira", "praça"], size: [2, 2], colorable: "#b03a3a", layer: 700, variants: 3, draw: (k, w, h) => {
    const col = k.tint("#b03a3a");
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.05 + ((w - 0.1) * i) / n;
      k.c.beginPath(); k.c.rect(x, -h / 2 + 0.05, (w - 0.1) / n + 0.005, h - 0.1);
      k.fill(k.lin(0, -h / 2, 0, h / 2, [[0, sh(i % 2 ? "#efe6d2" : col, 1.15)], [0.5, i % 2 ? "#e6dcc6" : col], [1, sh(i % 2 ? "#d8ccb2" : col, 0.75)]]));
    }
    k.line(-w / 2 + 0.05, 0, w / 2 - 0.05, 0, rgba("#000", 0.25), 0.03);
    k.rr(-w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1, 0.02).stroke(OUT, 0.035);
    k.c.fillStyle = col; for (let i = 0; i < 8; i++) { const x = -w / 2 + 0.05 + ((w - 0.1) * (i + 0.5)) / 8; k.c.beginPath(); k.c.arc(x, h / 2 - 0.05, 0.06, 0, Math.PI); k.c.fill(); }
  } },
  { id: "banca_frutas", name: "Banca de frutas", cat: "vila", tags: ["mercado", "feira"], size: [2, 1], draw: (k, w, h) => {
    k.wood(-w / 2, -h / 2, w, h, { base: "#8a5c36", planks: 2, r: 0.03 });
    for (let b = 0; b < 3; b++) { const bx = -0.62 + b * 0.62; k.rr(bx - 0.27, -0.35, 0.54, 0.7, 0.03).fs("#7a5232"); const col = k.pick(["#d23a2a", "#e8a42a", "#6aa83a", "#8a3a8a", "#e8d84a"]); for (let i = 0; i < 9; i++) { const x = bx + k.rnd(-0.18, 0.18), y = k.rnd(-0.26, 0.26); k.circ(x, y, 0.065).fs(k.sphere(x, y, 0.065, col, 1.4, 0.6), OUT, 0.01); } }
  } },
  { id: "poste_lampiao", name: "Poste com lampião", cat: "luz", tags: ["rua", "cidade", "luz"], size: [0.7, 0.7], layer: 700, light: { radius: 5, color: "#ffd28a", intensity: 0.9 }, draw: (k) => {
    k.circ(0, 0, 0.12).fs("#2a2c30");
    k.rr(-0.2, -0.2, 0.4, 0.4, 0.05).fs("#3a3d42"); k.rr(-0.14, -0.14, 0.28, 0.28, 0.03).fs(k.rad(0, 0, 0, 0.2, [[0, "#fff6d6"], [1, "#f5b84a"]]));
    k.glow(0, 0, 0.6, "#ffd28a", 0.55);
  } },
  { id: "bigorna", name: "Bigorna", cat: "vila", tags: ["ferreiro", "forja"], size: [1, 0.6], draw: (k) => {
    k.poly([[-0.45, -0.12], [0.2, -0.15], [0.42, -0.05], [0.42, 0.05], [0.2, 0.15], [-0.45, 0.12]]).fs(k.lin(0, -0.15, 0, 0.15, [[0, "#9aa0a8"], [0.5, "#5f646b"], [1, "#33363a"]]));
    k.rr(-0.25, -0.22, 0.35, 0.44, 0.04).fs(k.lit("#4a4d52", -0.25, -0.22, 0.35, 0.44));
  } },
  { id: "forja", name: "Forja", cat: "vila", tags: ["ferreiro", "fogo"], size: [2, 2], light: { radius: 5, color: "#ff7a2a", intensity: 1 }, draw: (k, w) => {
    k.rr(-w / 2, -w / 2, w, w, 0.1).fs(k.lit("#6e6862", -1, -1, 2, 2));
    k.circ(0, 0, 0.62).fs("#2a1d14");
    for (let i = 0; i < 26; i++) { const a = k.rnd(0, 6.28), d = 0.55 * Math.sqrt(k.r()); k.circ(Math.cos(a) * d, Math.sin(a) * d, k.rnd(0.04, 0.08)).fill(k.pick(["#ff6a00", "#c43c00", "#ffb000", "#3a2a20"])); }
    k.glow(0, 0, 1.1, "#ff6a1a", 0.5);
    k.rr(w / 2 - 0.35, -0.5, 0.25, 1.0, 0.05).fs(k.lit("#5a3a20", 0, -0.5, 0.25, 1));
  } },
  { id: "carrinho_mao", name: "Carrinho de mão", cat: "vila", tags: ["fazenda", "mercado"], size: [1, 1.6], draw: (k, w, h) => {
    k.line(-0.25, h / 2 - 0.05, -0.2, 0.2, "#5a3a20", 0.05); k.line(0.25, h / 2 - 0.05, 0.2, 0.2, "#5a3a20", 0.05);
    k.wood(-w / 2 + 0.05, -h / 2 + 0.1, w - 0.1, 0.95, { base: "#8a5c36", planks: 3, dir: "v", r: 0.05 });
    k.rr(-0.1, -h / 2 + 0.02, 0.2, 0.18, 0.06).fs("#3a3d42");
    if (k.r() < 0.6) for (let i = 0; i < 6; i++) k.circ(k.rnd(-0.3, 0.3), k.rnd(-0.55, 0.3), 0.09).fs(k.sphere(0, 0, 0.1, "#b39a6b", 1.2, 0.7), OUT, 0.012);
  } },
  { id: "carroca", name: "Carroça", cat: "vila", tags: ["estrada", "fazenda", "viagem"], size: [2, 3.2], variants: 2, draw: (k, w, h) => {
    for (const y of [-0.8, 0.8]) for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) k.rr(x - 0.08, y - 0.38, 0.16, 0.76, 0.05).fs("#3d2a18");
    k.wood(-w / 2 + 0.15, -h / 2 + 0.35, w - 0.3, h - 0.5, { base: "#8a5c36", planks: 5, dir: "v", r: 0.04 });
    k.line(0, -h / 2 + 0.35, 0, -h / 2 - 0.05, "#5a3a20", 0.06); k.line(-0.25, -h / 2 + 0.05, 0.25, -h / 2 + 0.05, "#5a3a20", 0.05);
    if (k.r() < 0.6) { k.rr(-w / 2 + 0.25, -0.6, w - 0.5, 1.6, 0.3).fs(k.lit("#d8cdb2", -0.7, -0.6, 1.4, 1.6)); for (let i = 0; i < 4; i++) k.line(-w / 2 + 0.25, -0.35 + i * 0.4, w / 2 - 0.25, -0.35 + i * 0.4, "#a89a7a", 0.03); }
  } },
  { id: "horta", name: "Horta / canteiro", cat: "vila", tags: ["fazenda", "jardim"], size: [2, 2], layer: 100, variants: 2, draw: (k, w) => {
    k.rr(-w / 2 + 0.05, -w / 2 + 0.05, w - 0.1, w - 0.1, 0.05).fs("#4a3626", "#2a1d12", 0.04);
    for (let r = 0; r < 4; r++) { const y = -0.7 + r * 0.46; k.rr(-0.85, y - 0.12, 1.7, 0.24, 0.1).fill("#5e442e"); const col = k.pick(["#5f9a3a", "#7ab04a", "#4a8a3a"]); for (let i = 0; i < 7; i++) { const x = -0.75 + i * 0.25; k.blob(x, y, 0.1, 0.35, 7).fs(k.sphere(x, y, 0.1, col, 1.3, 0.65), OUT, 0.01); } }
  } },
  { id: "varal", name: "Varal com roupas", cat: "vila", tags: ["casa", "vila"], size: [2.4, 0.5], layer: 700, draw: (k, w) => {
    k.line(-w / 2 + 0.08, 0, w / 2 - 0.08, 0, "#d8d0b8", 0.015);
    for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) k.circ(x, 0, 0.06).fs("#5a3a20");
    for (let i = 0; i < 4; i++) { const x = -0.75 + i * 0.5; k.rr(x - 0.15, -0.05, 0.3, 0.22, 0.03).fs(k.pick(["#e8e0d0", "#8a3a3a", "#3a5a8a", "#c8b070"]), OUT, 0.012); }
  } },
  { id: "vaso_flores", name: "Vaso de flores", cat: "vila", tags: ["jardim", "praça"], size: [0.8, 0.8], variants: 3, draw: (k) => {
    k.circ(0, 0, 0.34).fs(k.sphere(0, 0, 0.34, "#9a8a7a", 1.25, 0.6)); k.circ(0, 0, 0.27).fill("#3a2a1a");
    const col = k.pick(["#e85a8a", "#e8d34a", "#9a6ae8", "#e8743a"]);
    for (let i = 0; i < 9; i++) { const a = k.rnd(0, 6.28), d = k.rnd(0, 0.2); k.circ(Math.cos(a) * d, Math.sin(a) * d, 0.06).fs(col, sh(col, 0.5), 0.008); }
    for (let i = 0; i < 6; i++) { const a = k.rnd(0, 6.28); k.ell(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.07, 0.03, a).fill("#4f8a35"); }
  } },
  { id: "placa", name: "Placa / poste de sinalização", cat: "vila", tags: ["estrada", "taverna"], size: [1, 0.5], layer: 700, draw: (k) => { k.circ(0, 0, 0.07).fs("#5a3a20"); k.wood(-0.45, -0.12, 0.9, 0.24, { base: "#9a6b3d", r: 0.03 }); k.c.save(); k.c.globalAlpha = 0.6; k.line(-0.3, 0, 0.3, 0, "#2a1a0e", 0.025); k.c.restore(); } },
  { id: "barco", name: "Barco a remo", cat: "vila", tags: ["rio", "lago", "doca", "mar"], size: [1.4, 3], variants: 2, draw: (k, w, h) => {
    k.c.beginPath(); k.c.moveTo(0, -h / 2 + 0.05); k.c.quadraticCurveTo(w / 2, -h / 4, w / 2 - 0.05, h / 2 - 0.15); k.c.lineTo(-w / 2 + 0.05, h / 2 - 0.15); k.c.quadraticCurveTo(-w / 2, -h / 4, 0, -h / 2 + 0.05); k.c.closePath();
    k.fs(k.lit("#7a5232", -0.7, -1.5, 1.4, 3));
    k.c.save(); k.c.clip(); k.c.strokeStyle = rgba("#000", 0.3); k.c.lineWidth = 0.015; for (let i = -3; i <= 3; i++) { k.c.beginPath(); k.c.moveTo(i * 0.16, -h / 2); k.c.lineTo(i * 0.2, h / 2); k.c.stroke(); } k.c.restore();
    for (const y of [-0.3, 0.5]) k.wood(-w / 2 + 0.12, y - 0.1, w - 0.24, 0.2, { base: "#9a6b3d", r: 0.02 });
    k.line(-0.6, 0.1, 0.6, 0.25, "#6e4628", 0.04);
  } },
  { id: "cais", name: "Pilar de cais", cat: "vila", tags: ["doca", "mar"], size: [0.6, 0.6], draw: (k) => { k.circ(0, 0, 0.24).fs(k.sphere(0, 0, 0.24, "#6e4e30", 1.2, 0.6)); for (let r = 0.06; r < 0.22; r += 0.05) k.circ(0, 0, r).stroke(rgba("#3a2817", 0.5), 0.01); k.circ(0, 0, 0.26).stroke("#8a7a5a", 0.03); } },
];

export const LIGHTS = [
  { id: "tocha", name: "Tocha de parede", cat: "luz", tags: ["luz", "masmorra", "corredor"], size: [0.5, 0.5], wallAlign: true, light: { radius: 5, color: "#ffa04a", intensity: 0.95 }, draw: (k) => { k.rr(-0.06, -0.24, 0.12, 0.3, 0.03).fs("#3a3d42"); k.line(0, -0.1, 0, 0.12, "#5a3a20", 0.07); k.flame(0, 0.12, 0.11); } },
  { id: "vela", name: "Vela", cat: "luz", tags: ["luz", "templo", "quarto"], size: [0.3, 0.3], shadow: 0.4, light: { radius: 2, color: "#ffc070", intensity: 0.6 }, draw: (k) => { k.circ(0, 0, 0.07).fs("#efe6cf", OUT, 0.012); k.glow(0, 0, 0.25, "#ffb347", 0.5); k.circ(0, 0, 0.025).fill("#ffd66b"); } },
  { id: "velas", name: "Grupo de velas", cat: "luz", tags: ["luz", "templo", "ritual"], size: [0.7, 0.7], shadow: 0.4, light: { radius: 3, color: "#ffc070", intensity: 0.7 }, draw: (k) => { for (let i = 0; i < 5; i++) { const x = k.rnd(-0.22, 0.22), y = k.rnd(-0.22, 0.22), r = k.rnd(0.04, 0.07); k.circ(x, y, r).fs("#efe6cf", OUT, 0.01); k.glow(x, y, 0.2, "#ffb347", 0.4); k.circ(x, y, 0.02).fill("#ffd66b"); } } },
  { id: "candelabro", name: "Candelabro de chão", cat: "luz", tags: ["luz", "nobre", "templo"], size: [1, 1], light: { radius: 4, color: "#ffc070", intensity: 0.8 }, draw: (k) => {
    k.circ(0, 0, 0.12).fs(k.sphere(0, 0, 0.12, "#c9a03a", 1.5, 0.5));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 - 1.57; const x = Math.cos(a) * 0.32, y = Math.sin(a) * 0.32; k.line(0, 0, x, y, "#b08a2a", 0.035); k.circ(x, y, 0.06).fs("#efe6cf", OUT, 0.01); k.glow(x, y, 0.22, "#ffb347", 0.45); k.circ(x, y, 0.02).fill("#ffd66b"); }
  } },
  { id: "lanterna", name: "Lanterna", cat: "luz", tags: ["luz", "acampamento", "navio"], size: [0.5, 0.5], light: { radius: 4, color: "#ffcc80", intensity: 0.8 }, draw: (k) => { k.rr(-0.16, -0.16, 0.32, 0.32, 0.04).fs("#2f3236"); k.rr(-0.11, -0.11, 0.22, 0.22, 0.03).fs(k.rad(0, 0, 0, 0.16, [[0, "#fff4d0"], [1, "#f0a83a"]])); k.glow(0, 0, 0.45, "#ffcc80", 0.5); k.circ(0, 0, 0.05).stroke("#2f3236", 0.025); } },
  { id: "lustre", name: "Lustre", cat: "luz", tags: ["luz", "salão", "nobre", "taverna"], size: [2, 2], layer: 700, shadow: 0.5, light: { radius: 7, color: "#ffd090", intensity: 0.9 }, draw: (k, w) => {
    const R = w / 2 - 0.15;
    k.circ(0, 0, R).stroke("#5a3a20", 0.09); k.circ(0, 0, R).stroke("#7a5232", 0.05);
    for (let i = 0; i < 4; i++) k.line(0, 0, Math.cos(i * 1.57 + 0.78) * R, Math.sin(i * 1.57 + 0.78) * R, "#5a3a20", 0.05);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; const x = Math.cos(a) * R, y = Math.sin(a) * R; k.circ(x, y, 0.06).fs("#efe6cf", OUT, 0.01); k.glow(x, y, 0.25, "#ffb347", 0.45); k.circ(x, y, 0.022).fill("#ffd66b"); }
    k.circ(0, 0, 0.12).fs(k.sphere(0, 0, 0.12, "#7a5232"));
  } },
];
