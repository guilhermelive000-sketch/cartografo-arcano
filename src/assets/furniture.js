// Móveis e objetos de interior. Origem no centro; frente do móvel voltada para +y.
import { OUT, LW, sh, mix, rgba } from "./kit.js";

const W1 = "#8a5c36", W1D = "#56361e", WD = "#5b3b24", WDD = "#36230f";

function tableTop(k, w, h, base = W1, round = false) {
  if (round) {
    const r = Math.min(w, h) / 2 - 0.04;
    k.circ(0, 0, r).fill(k.sphere(0, 0, r, base, 1.15, 0.75)).stroke();
    const c = k.c; c.save(); k.circ(0, 0, r); c.clip();
    c.strokeStyle = sh(W1D, 1); c.globalAlpha = 0.3; c.lineWidth = 0.012;
    const n = Math.round(r * 10);
    for (let i = -n; i <= n; i++) { const y = (i / n) * r; c.beginPath(); c.moveTo(-r, y); c.lineTo(r, y + k.rnd(-0.02, 0.02)); c.stroke(); }
    c.globalAlpha = 0.6; c.strokeStyle = sh(W1D, 0.8); c.lineWidth = 0.02;
    for (let i = -2; i <= 2; i++) { const y = (i / 2.5) * r; c.beginPath(); c.moveTo(-r, y); c.lineTo(r, y); c.stroke(); }
    c.restore(); c.globalAlpha = 1;
    k.circ(0, 0, r * 0.94).stroke(rgba("#000000", 0.25), 0.02);
  } else {
    k.wood(-w / 2 + 0.04, -h / 2 + 0.04, w - 0.08, h - 0.08, { base, dark: W1D, dir: "h", planks: Math.max(2, Math.round(h * 3)), r: 0.04 });
  }
}

function mug(k, x, y, r = 0.07) { k.circ(x, y, r).fs(k.sphere(x, y, r, "#9a8b70", 1.3, 0.6), OUT, 0.015); k.circ(x, y, r * 0.65).fill("#4a2f12"); k.line(x + r, y, x + r * 1.6, y, OUT, 0.02); }
function plate(k, x, y, r = 0.1, food = true) {
  k.circ(x, y, r).fs("#d8d2c4", OUT, 0.012); k.circ(x, y, r * 0.7).stroke(rgba("#000", 0.2), 0.01);
  if (food) { k.blob(x, y, r * 0.5, 0.3, 7).fill(k.pick(["#9c5a2c", "#b5762f", "#6f8f3a", "#a33a2a"])); }
}
function candle(k, x, y, r = 0.045) {
  k.circ(x, y, r).fs("#efe6cf", OUT, 0.01);
  k.glow(x, y, r * 4, "#ffb347", 0.45);
  k.circ(x, y, r * 0.35).fill("#ffd66b");
}
function book(k, x, y, w, h, ang, col) {
  const c = k.c; c.save(); c.translate(x, y); c.rotate(ang);
  k.rr(-w / 2, -h / 2, w, h, 0.01).fs(k.lit(col, -w / 2, -h / 2, w, h), OUT, 0.012);
  k.line(-w / 2 + 0.02, -h / 2 + 0.01, -w / 2 + 0.02, h / 2 - 0.01, sh(col, 0.6), 0.012);
  c.restore();
}
const BOOK_COLS = ["#7a2a2a", "#2a4a7a", "#2f5a32", "#6a4a1a", "#5a2a5a", "#8a6a2a", "#3a3a3a"];

export const FURNITURE = [
  { id: "mesa_redonda", name: "Mesa redonda", cat: "moveis", tags: ["taverna", "mesa"], size: [1.4, 1.4], draw: (k, w, h) => { tableTop(k, w, h, W1, true); if (k.r() < 0.7) mug(k, -0.2, -0.15); if (k.r() < 0.6) plate(k, 0.2, 0.15); } , variants: 3 },
  { id: "mesa_retangular", name: "Mesa retangular", cat: "moveis", tags: ["mesa"], size: [2, 1], draw: (k, w, h) => { tableTop(k, w, h); if (k.r() < 0.6) plate(k, -0.4, 0); if (k.r() < 0.6) mug(k, 0.45, -0.1); }, variants: 3 },
  { id: "mesa_longa", name: "Mesa de banquete", cat: "moveis", tags: ["mesa", "salão"], size: [3, 1.1], draw: (k, w, h) => { tableTop(k, w, h, "#7a4f2e"); for (let i = 0; i < 5; i++) plate(k, -1.1 + i * 0.55, (i % 2 ? 0.25 : -0.25), 0.09, k.r() < 0.7); candle(k, 0, 0); candle(k, -0.85, 0); candle(k, 0.85, 0); } },
  { id: "mesa_pequena", name: "Mesa pequena", cat: "moveis", tags: ["mesa"], size: [1, 1], draw: (k, w, h) => { tableTop(k, w, h, "#946240"); if (k.r() < 0.5) candle(k, 0.15, -0.15); } , variants: 2 },
  { id: "cadeira", name: "Cadeira", cat: "moveis", tags: ["assento"], size: [0.6, 0.6], draw: (k, w, h) => {
    k.wood(-0.25, -0.22, 0.5, 0.48, { base: "#8e5f37", dark: W1D, dir: "h", r: 0.04 });
    k.wood(-0.27, -0.3, 0.54, 0.12, { base: "#6e4628", dark: WDD, dir: "h", r: 0.03 });
  } },
  { id: "cadeira_estofada", name: "Poltrona", cat: "moveis", tags: ["assento"], size: [0.95, 0.9], colorable: "#7a2a2a", draw: (k, w, h) => {
    const col = k.tint("#7a2a2a");
    k.rr(-0.45, -0.42, 0.9, 0.84, 0.12).fs(k.lit(sh(col, 0.85), -0.45, -0.42, 0.9, 0.84));
    k.rr(-0.32, -0.22, 0.64, 0.58, 0.1).fs(k.sphere(0, 0.05, 0.4, col, 1.25, 0.7));
    k.rr(-0.45, -0.42, 0.9, 0.2, 0.08).fs(k.lit(sh(col, 0.75), -0.45, -0.42, 0.9, 0.2));
  } },
  { id: "banco", name: "Banco comprido", cat: "moveis", tags: ["assento"], size: [2, 0.5], draw: (k, w, h) => { k.wood(-w / 2 + 0.03, -h / 2 + 0.05, w - 0.06, h - 0.1, { base: "#8a5c36", planks: 2, r: 0.03 }); } },
  { id: "banquinho", name: "Banquinho", cat: "moveis", tags: ["assento", "taverna"], size: [0.5, 0.5], draw: (k) => { k.circ(0, 0, 0.21).fs(k.sphere(0, 0, 0.21, "#8a5c36", 1.2, 0.7)); k.circ(0, 0, 0.14).stroke(rgba("#000", 0.25), 0.015); } },
  { id: "cama", name: "Cama de solteiro", cat: "moveis", tags: ["quarto"], size: [1.1, 2], colorable: "#3f5a8a", wallAlign: true, draw: (k, w, h) => {
    const col = k.tint("#3f5a8a");
    k.wood(-w / 2 + 0.03, -h / 2 + 0.03, w - 0.06, h - 0.06, { base: "#6e4628", dark: WDD, dir: "v", r: 0.04 });
    k.rr(-w / 2 + 0.1, -h / 2 + 0.12, w - 0.2, h - 0.2, 0.06).fs("#e9e3d3");
    k.rr(-w / 2 + 0.2, -h / 2 + 0.16, w - 0.4, 0.3, 0.08).fs(k.sphere(0, -h / 2 + 0.3, 0.3, "#f4efe3", 1.1, 0.75));
    k.rr(-w / 2 + 0.08, -h / 2 + 0.62, w - 0.16, h - 0.74, 0.07).fs(k.lit(col, -0.5, 0, 1, 1));
    k.c.save(); k.rr(-w / 2 + 0.08, -h / 2 + 0.62, w - 0.16, h - 0.74, 0.07); k.c.clip();
    k.c.strokeStyle = sh(col, 0.7); k.c.lineWidth = 0.02; k.c.globalAlpha = 0.6;
    for (let i = 0; i < 4; i++) { k.c.beginPath(); k.c.moveTo(-w / 2, -h / 2 + 0.75 + i * 0.3); k.c.bezierCurveTo(-0.1, -h / 2 + 0.8 + i * 0.3, 0.1, -h / 2 + 0.7 + i * 0.3, w / 2, -h / 2 + 0.78 + i * 0.3); k.c.stroke(); }
    k.c.restore(); k.c.globalAlpha = 1;
    k.rr(-w / 2 + 0.08, -h / 2 + 0.62, w - 0.16, 0.12, 0.04).fill(sh(col, 1.2));
  } },
  { id: "cama_casal", name: "Cama de casal", cat: "moveis", tags: ["quarto", "nobre"], size: [2, 2.1], colorable: "#7a2a3a", wallAlign: true, draw: (k, w, h) => {
    const col = k.tint("#7a2a3a");
    k.wood(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, h - 0.04, { base: "#5e3b22", dark: WDD, dir: "v", r: 0.06 });
    k.rr(-w / 2 + 0.12, -h / 2 + 0.12, w - 0.24, h - 0.22, 0.06).fs("#ece6d6");
    for (const sx of [-0.45, 0.45]) k.rr(sx - 0.36, -h / 2 + 0.18, 0.72, 0.32, 0.1).fs(k.sphere(sx, -h / 2 + 0.32, 0.36, "#f6f1e6", 1.1, 0.78));
    k.rr(-w / 2 + 0.1, -h / 2 + 0.66, w - 0.2, h - 0.8, 0.08).fs(k.lit(col, -1, 0, 2, 1.4));
    k.rr(-w / 2 + 0.1, -h / 2 + 0.66, w - 0.2, 0.16, 0.05).fill(sh(col, 1.25));
    k.c.save(); k.rr(-w / 2 + 0.1, -h / 2 + 0.66, w - 0.2, h - 0.8, 0.08); k.c.clip();
    k.c.strokeStyle = "#d8b45a"; k.c.lineWidth = 0.025; k.rr(-w / 2 + 0.2, -h / 2 + 0.9, w - 0.4, h - 1.12, 0.05); k.c.stroke(); k.c.restore();
  } },
  { id: "estante", name: "Estante de livros", cat: "moveis", tags: ["biblioteca", "estudo"], size: [2, 0.6], wallAlign: true, draw: (k, w, h) => {
    k.wood(-w / 2, -h / 2, w, h, { base: "#5e3b22", dark: WDD, dir: "h", r: 0.03 });
    k.rr(-w / 2 + 0.06, -h / 2 + 0.07, w - 0.12, h - 0.14, 0.02).fill("#2a1a0e");
    let x = -w / 2 + 0.08;
    while (x < w / 2 - 0.1) {
      const bw = k.rnd(0.06, 0.12), col = k.pick(BOOK_COLS);
      if (k.r() < 0.12) { x += bw; continue; }
      k.rr(x, -h / 2 + 0.09 + k.rnd(0, 0.04), bw - 0.01, h - 0.2 - k.rnd(0, 0.06), 0.01).fs(k.lit(col, x, -0.3, bw, 0.6), OUT, 0.01);
      x += bw;
    }
    for (const sx of [-0.33, 0.33]) k.line(sx * w, -h / 2 + 0.06, sx * w, h / 2 - 0.06, "#4a2e18", 0.05);
  } },
  { id: "bau", name: "Baú", cat: "moveis", tags: ["tesouro", "armazenamento"], size: [1, 0.7], draw: (k, w, h) => {
    k.wood(-w / 2 + 0.04, -h / 2 + 0.04, w - 0.08, h - 0.08, { base: "#7a4f2c", dark: WDD, dir: "h", planks: 3, r: 0.05 });
    for (const x of [-0.3, 0.3]) k.rr(x - 0.04, -h / 2 + 0.03, 0.08, h - 0.06, 0.01).fs(k.lin(0, -0.3, 0, 0.3, [[0, "#8d939a"], [1, "#4b4f55"]]), OUT, 0.012);
    k.rr(-0.07, h / 2 - 0.16, 0.14, 0.12, 0.02).fs("#c9a645", OUT, 0.012);
  } },
  { id: "bau_tesouro", name: "Baú de tesouro (aberto)", cat: "masmorra", tags: ["tesouro", "ouro"], size: [1.1, 0.9], draw: (k, w, h) => {
    k.wood(-0.5, -0.12, 1, 0.5, { base: "#7a4f2c", dark: WDD, dir: "h", planks: 2, r: 0.04 });
    k.rr(-0.44, -0.08, 0.88, 0.4, 0.03).fill("#2a1a0e");
    for (let i = 0; i < 26; i++) { const x = k.rnd(-0.4, 0.4), y = k.rnd(-0.05, 0.28); k.circ(x, y, 0.045).fs(k.sphere(x, y, 0.045, "#e0b23a", 1.5, 0.6), "#6b4c0f", 0.01); }
    for (let i = 0; i < 3; i++) { const x = k.rnd(-0.3, 0.3), y = k.rnd(0, 0.25); k.poly([[x, y - 0.05], [x + 0.04, y], [x, y + 0.05], [x - 0.04, y]]).fs(k.pick(["#d63a3a", "#3ad6a0", "#4a6ae0"]), OUT, 0.01); }
    k.wood(-0.5, -0.45, 1, 0.3, { base: "#6a4426", dark: WDD, dir: "h", r: 0.04 });
    k.glow(0, 0.1, 0.6, "#ffd36b", 0.3);
  } },
  { id: "barril", name: "Barril", cat: "moveis", tags: ["taverna", "armazenamento", "adega"], size: [0.8, 0.8], variants: 2, draw: (k) => {
    const r = 0.37;
    k.circ(0, 0, r).fs(k.sphere(0, 0, r, "#8a5a32", 1.2, 0.65));
    const c = k.c; c.save(); k.circ(0, 0, r); c.clip();
    c.strokeStyle = "#4a2e17"; c.lineWidth = 0.015;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 0.1, -r); c.lineTo(i * 0.1, r); c.stroke(); }
    c.restore();
    k.circ(0, 0, r - 0.03).stroke("#3d4044", 0.04);
    k.circ(0, 0, r * 0.62).stroke("#3d4044", 0.03);
    if (k.r() < 0.5) k.circ(0.08, -0.06, 0.05).fs("#6a4426", OUT, 0.01);
  } },
  { id: "barril_deitado", name: "Barril deitado", cat: "moveis", tags: ["adega", "taverna"], size: [1.2, 0.8], draw: (k, w, h) => {
    k.c.beginPath(); k.c.moveTo(-0.55, -0.3); k.c.quadraticCurveTo(0, -0.42, 0.55, -0.3); k.c.lineTo(0.55, 0.3); k.c.quadraticCurveTo(0, 0.42, -0.55, 0.3); k.c.closePath();
    k.fs(k.lin(0, -0.4, 0, 0.4, [[0, "#a9764a"], [0.45, "#8a5a32"], [1, "#4e3119"]]));
    for (const x of [-0.42, -0.15, 0.15, 0.42]) k.line(x, -0.36 + Math.abs(x) * 0.1, x, 0.36 - Math.abs(x) * 0.1, "#3d4044", 0.04);
    k.ell(-0.55, 0, 0.06, 0.3).fs("#6a4426");
  } },
  { id: "caixote", name: "Caixote", cat: "moveis", tags: ["armazenamento", "doca", "mercado"], size: [1, 1], variants: 2, draw: (k, w, h) => {
    const s = 0.9;
    k.wood(-s / 2, -s / 2, s, s, { base: k.pick(["#9a6b3d", "#8b5f36", "#a8794a"]), dark: W1D, dir: "h", planks: 4, r: 0.02 });
    k.line(-s / 2 + 0.06, -s / 2 + 0.06, s / 2 - 0.06, s / 2 - 0.06, "#5a3a20", 0.07);
    k.rr(-s / 2 + 0.02, -s / 2 + 0.02, s - 0.04, s - 0.04, 0.02).stroke("#5a3a20", 0.06);
    k.rr(-s / 2, -s / 2, s, s, 0.02).stroke();
  } },
  { id: "caixotes_pilha", name: "Pilha de caixotes", cat: "moveis", tags: ["armazenamento", "doca"], size: [1.6, 1.6], draw: (k) => {
    const box = (x, y, s, b) => { k.wood(x - s / 2, y - s / 2, s, s, { base: b, dark: W1D, planks: 3, r: 0.02 }); k.line(x - s / 2 + 0.05, y - s / 2 + 0.05, x + s / 2 - 0.05, y + s / 2 - 0.05, "#5a3a20", 0.05); k.rr(x - s / 2, y - s / 2, s, s, 0.02).stroke("#4a2e18", 0.05); };
    box(0.32, 0.32, 0.78, "#8b5f36"); box(-0.3, 0.3, 0.74, "#9a6b3d"); box(-0.05, -0.32, 0.8, "#a8794a");
    k.c.save(); k.c.globalAlpha = 0.25; k.rr(-0.45, -0.72, 0.8, 0.8, 0.02).fill("#fff"); k.c.restore();
  } },
  { id: "armario", name: "Armário / guarda-roupa", cat: "moveis", tags: ["quarto", "armazenamento"], size: [1.5, 0.7], wallAlign: true, draw: (k, w, h) => {
    k.wood(-w / 2, -h / 2, w, h, { base: "#6e4628", dark: WDD, dir: "h", r: 0.03 });
    k.rr(-w / 2 + 0.08, -h / 2 + 0.08, w - 0.16, h - 0.16, 0.02).stroke(sh("#6e4628", 0.6), 0.025);
    k.line(0, -h / 2 + 0.08, 0, h / 2 - 0.08, sh("#6e4628", 0.6), 0.02);
  } },
  { id: "lareira", name: "Lareira", cat: "moveis", tags: ["taverna", "salão", "fogo"], size: [2, 1], wallAlign: true, light: { radius: 6, color: "#ff9d4a", intensity: 1 }, draw: (k, w, h) => {
    const st = "#6e6862";
    k.rr(-w / 2, -h / 2, w, h, 0.05).fs(k.lit(st, -1, -0.5, 2, 1));
    const c = k.c; c.save(); k.rr(-w / 2, -h / 2, w, h, 0.05); c.clip();
    c.strokeStyle = "#2e2a26"; c.lineWidth = 0.02;
    for (let x = -w / 2; x < w / 2; x += 0.25) { c.beginPath(); c.moveTo(x, -h / 2); c.lineTo(x, h / 2); c.stroke(); }
    for (let y = -h / 2 + 0.25; y < h / 2; y += 0.25) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke(); }
    c.restore();
    k.rr(-w / 2 + 0.3, -h / 2 + 0.2, w - 0.6, h - 0.2, 0.04).fs("#1d1410");
    for (let i = 0; i < 3; i++) k.rr(-0.4 + i * 0.25, -0.05 + (i % 2) * 0.1, 0.5, 0.1, 0.03).fs("#4a2c15", OUT, 0.012);
    k.flame(0, 0.12, 0.22);
  } },
  { id: "balcao", name: "Balcão de taverna", cat: "moveis", tags: ["taverna", "bar"], size: [3, 1], variants: 2, draw: (k, w, h) => {
    k.wood(-w / 2, -h / 2 + 0.1, w, h - 0.2, { base: "#6b4226", dark: WDD, dir: "h", planks: 2, r: 0.05 });
    k.rr(-w / 2 + 0.06, -h / 2 + 0.16, w - 0.12, 0.1, 0.02).fill(rgba("#fff", 0.12));
    for (let i = 0; i < 5; i++) if (k.r() < 0.75) mug(k, -1.2 + i * 0.6 + k.rnd(-0.1, 0.1), k.rnd(-0.12, 0.12));
    for (let i = 0; i < 3; i++) { const x = k.rnd(-1.3, 1.3); k.circ(x, 0.18, 0.06).fs(k.sphere(x, 0.18, 0.06, k.pick(["#2f6b3a", "#6b2f2f", "#3a3f7a"]), 1.4, 0.6), OUT, 0.01); }
  } },
  { id: "tapete", name: "Tapete retangular", cat: "moveis", tags: ["decoração"], size: [2, 3], layer: 100, shadow: 0, colorable: "#8a2e2e", draw: (k, w, h) => {
    const col = k.tint("#8a2e2e");
    k.rr(-w / 2 + 0.08, -h / 2 + 0.08, w - 0.16, h - 0.16, 0.04).fs(col, sh(col, 0.5), 0.025);
    k.rr(-w / 2 + 0.22, -h / 2 + 0.22, w - 0.44, h - 0.44, 0.02).stroke("#d6b25a", 0.05);
    k.rr(-w / 2 + 0.34, -h / 2 + 0.34, w - 0.68, h - 0.68, 0.02).fill(sh(col, 0.8));
    k.poly([[0, -h / 2 + 0.55], [w / 2 - 0.5, 0], [0, h / 2 - 0.55], [-w / 2 + 0.5, 0]]).fs(sh(col, 1.25), "#d6b25a", 0.03);
    k.circ(0, 0, 0.18).fs("#d6b25a");
    const c = k.c; c.strokeStyle = "#e7dcc2"; c.lineWidth = 0.015;
    for (let x = -w / 2 + 0.12; x < w / 2 - 0.1; x += 0.06) for (const y of [-h / 2 + 0.08, h / 2 - 0.08]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + (y < 0 ? -0.07 : 0.07)); c.stroke(); }
  } },
  { id: "tapete_redondo", name: "Tapete redondo", cat: "moveis", tags: ["decoração"], size: [2.4, 2.4], layer: 100, shadow: 0, colorable: "#2e4a7a", draw: (k, w, h) => {
    const col = k.tint("#2e4a7a"); const r = w / 2 - 0.08;
    k.circ(0, 0, r).fs(col, sh(col, 0.5), 0.025);
    k.circ(0, 0, r - 0.14).stroke("#d6b25a", 0.05);
    k.circ(0, 0, r * 0.55).fs(sh(col, 1.25), "#d6b25a", 0.03);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.circ(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, 0.07).fill("#d6b25a"); }
  } },
  { id: "escrivaninha", name: "Escrivaninha", cat: "moveis", tags: ["estudo", "biblioteca"], size: [1.6, 0.9], wallAlign: true, draw: (k, w, h) => {
    tableTop(k, w, h, "#6b4429");
    k.rr(-0.5, -0.15, 0.4, 0.3, 0.01).fs("#efe4c6", OUT, 0.012); k.rr(-0.44, -0.1, 0.4, 0.3, 0.01).fs("#f5ecd2", OUT, 0.012);
    k.c.strokeStyle = rgba("#000", 0.4); k.c.lineWidth = 0.008; for (let i = 0; i < 5; i++) { k.c.beginPath(); k.c.moveTo(-0.4, -0.04 + i * 0.045); k.c.lineTo(-0.1, -0.04 + i * 0.045); k.c.stroke(); }
    book(k, 0.3, 0, 0.32, 0.24, 0.2, "#5a2a5a");
    k.circ(0.0, -0.22, 0.05).fs("#1a1a2a", OUT, 0.01); k.line(0.02, -0.22, 0.18, -0.36, "#e9e2d0", 0.02);
    candle(k, 0.6, -0.25);
  } },
  { id: "fogao", name: "Fogão a lenha", cat: "moveis", tags: ["cozinha"], size: [1.2, 1], wallAlign: true, light: { radius: 3, color: "#ff8a3a", intensity: 0.6 }, draw: (k, w, h) => {
    k.rr(-w / 2, -h / 2, w, h, 0.06).fs(k.lit("#5d5a57", -0.6, -0.5, 1.2, 1));
    k.rr(-w / 2 + 0.1, -h / 2 + 0.1, w - 0.2, h - 0.2, 0.04).fs("#2b2826");
    for (const x of [-0.25, 0.25]) { k.circ(x, -0.1, 0.18).fs("#1a1817", "#55514d", 0.03); }
    k.circ(-0.25, -0.1, 0.15).fs(k.sphere(-0.25, -0.1, 0.15, "#3f4246", 1.3, 0.6));
    k.rr(-0.3, 0.22, 0.6, 0.14, 0.03).fs("#3a1d10"); k.glow(0, 0.29, 0.3, "#ff7a2a", 0.6);
  } },
  { id: "mesa_alquimia", name: "Mesa de alquimia", cat: "moveis", tags: ["mago", "laboratório"], size: [2, 1], wallAlign: true, light: { radius: 2.5, color: "#7dffb0", intensity: 0.5 }, draw: (k, w, h) => {
    tableTop(k, w, h, "#5e3d26");
    const fl = (x, y, r, col) => { k.circ(x, y, r).fs(k.sphere(x, y, r, col, 1.5, 0.55), OUT, 0.012); k.circ(x - r * 0.3, y - r * 0.3, r * 0.25).fill(rgba("#fff", 0.6)); };
    fl(-0.7, -0.2, 0.12, "#3ad17a"); fl(-0.45, 0.15, 0.09, "#d13a6a"); fl(-0.2, -0.15, 0.1, "#3a7ad1"); fl(0.55, 0.2, 0.08, "#d1b23a");
    k.glow(-0.7, -0.2, 0.4, "#3ad17a", 0.35);
    k.circ(0.15, 0.1, 0.14).fs("#7a746c", OUT, 0.015); k.circ(0.15, 0.1, 0.09).fill("#4a453f"); k.line(0.15, 0.1, 0.32, -0.08, "#8a8278", 0.04);
    book(k, 0.65, -0.2, 0.3, 0.22, -0.3, "#2a4a3a");
  } },
  { id: "caldeirao", name: "Caldeirão", cat: "moveis", tags: ["bruxa", "cozinha", "mago"], size: [1, 1], light: { radius: 2.5, color: "#7dff6a", intensity: 0.5 }, draw: (k) => {
    k.circ(0, 0, 0.44).fs(k.sphere(0, 0, 0.44, "#3a3d42", 1.4, 0.5));
    k.circ(0, 0, 0.34).fill("#1a1c1f");
    k.circ(0, 0, 0.3).fill(k.rad(0, 0, 0, 0.3, [[0, "#b6ff7a"], [1, "#2f8a2a"]]));
    for (let i = 0; i < 5; i++) { const x = k.rnd(-0.18, 0.18), y = k.rnd(-0.18, 0.18); k.circ(x, y, k.rnd(0.03, 0.06)).stroke(rgba("#e9ffd9", 0.7), 0.012); }
    k.glow(0, 0, 0.7, "#7dff6a", 0.35);
  } },
  { id: "prateleira_garrafas", name: "Prateleira de garrafas", cat: "moveis", tags: ["taverna", "bar", "adega"], size: [2, 0.5], wallAlign: true, draw: (k, w, h) => {
    k.wood(-w / 2, -h / 2, w, h, { base: "#5e3b22", dark: WDD, r: 0.02 });
    for (let x = -w / 2 + 0.12; x < w / 2 - 0.08; x += 0.15) { const col = k.pick(["#2f6b3a", "#6b2f2f", "#3a3f7a", "#7a6a2a", "#2b2b2b"]); k.circ(x, k.rnd(-0.08, 0.08), 0.06).fs(k.sphere(x, 0, 0.06, col, 1.6, 0.5), OUT, 0.01); }
  } },
  { id: "sacos", name: "Sacos de grãos", cat: "moveis", tags: ["armazenamento", "cozinha", "mercado"], size: [1.1, 1.1], variants: 2, draw: (k) => {
    const bag = (x, y, r, a) => { k.blob(x, y, r, 0.12, 10, a).fs(k.sphere(x, y, r, "#b39a6b", 1.2, 0.65)); k.c.save(); k.c.globalAlpha = 0.5; k.line(x - r * 0.5, y - r * 0.6, x - r * 0.2, y - r * 0.85, "#6d5a3a", 0.03); k.c.restore(); };
    bag(-0.2, 0.15, 0.3, 0.2); bag(0.22, 0.12, 0.28, 1); bag(0, -0.2, 0.32, 2);
  } },
  { id: "jarros", name: "Jarros de barro", cat: "moveis", tags: ["cozinha", "decoração", "deserto"], size: [0.7, 0.7], variants: 2, draw: (k) => {
    for (const [x, y, r] of [[-0.12, 0.08, 0.18], [0.15, 0.1, 0.15], [0.02, -0.15, 0.16]]) { k.circ(x, y, r).fs(k.sphere(x, y, r, "#a8653a", 1.35, 0.6)); k.circ(x, y, r * 0.45).fs("#3a2010", OUT, 0.012); }
  } },
  { id: "lenha", name: "Pilha de lenha", cat: "moveis", tags: ["cozinha", "acampamento", "vila"], size: [1.2, 0.8], draw: (k) => {
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row % 2; i++) {
      const x = -0.42 + i * 0.28 + (row % 2) * 0.14, y = -0.22 + row * 0.2;
      k.rr(x - 0.14, y - 0.09, 0.5, 0.18, 0.08).fs(k.lin(0, y - 0.09, 0, y + 0.09, [[0, "#8a6040"], [1, "#4e331e"]]), OUT, 0.012);
      k.circ(x - 0.14, y, 0.085).fs("#c49a6c", OUT, 0.012); k.circ(x - 0.14, y, 0.04).stroke("#8a6040", 0.01);
    }
  } },
  { id: "trono", name: "Trono", cat: "moveis", tags: ["nobre", "castelo", "salão"], size: [1.4, 1.4], colorable: "#7a1f2a", wallAlign: true, draw: (k) => {
    const col = k.tint("#7a1f2a"), gold = "#c9a03a";
    k.rr(-0.65, -0.65, 1.3, 1.3, 0.1).fs(k.lit("#5e3b22", -0.6, -0.6, 1.2, 1.2));
    k.rr(-0.65, -0.65, 1.3, 0.35, 0.08).fs(k.lit(gold, -0.6, -0.6, 1.2, 0.3), "#5a4410");
    k.rr(-0.42, -0.3, 0.84, 0.85, 0.1).fs(k.sphere(0, 0.1, 0.6, col, 1.25, 0.65));
    for (const sx of [-0.55, 0.55]) k.rr(sx - 0.1, -0.3, 0.2, 0.9, 0.05).fs(k.lit(gold, sx - 0.1, -0.3, 0.2, 0.9), "#5a4410");
    k.circ(0, -0.48, 0.08).fs("#d63a3a", "#5a4410", 0.02);
  } },
  { id: "manequim", name: "Boneco de treino", cat: "moveis", tags: ["quartel", "treino"], size: [0.8, 0.8], draw: (k) => {
    k.line(-0.35, 0, 0.35, 0, "#6e4628", 0.09);
    k.circ(0, 0, 0.22).fs(k.sphere(0, 0, 0.22, "#c2a56a", 1.2, 0.6));
    k.c.save(); k.c.globalAlpha = 0.6; k.line(-0.15, -0.05, 0.15, 0.08, "#7a6234", 0.03); k.c.restore();
    k.circ(0, -0.05, 0.11).fs(k.sphere(0, -0.05, 0.11, "#d6be86", 1.2, 0.7));
  } },
  { id: "armeiro", name: "Suporte de armas", cat: "moveis", tags: ["quartel", "arsenal"], size: [2, 0.6], wallAlign: true, draw: (k, w, h) => {
    k.wood(-w / 2, -h / 2 + 0.1, w, 0.15, { base: "#5e3b22", r: 0.02 });
    for (let i = 0; i < 6; i++) {
      const x = -0.8 + i * 0.32;
      if (i % 2) { k.line(x, -0.25, x, 0.28, "#6e4628", 0.04); k.poly([[x - 0.04, -0.25], [x + 0.04, -0.25], [x, -0.36]]).fs("#a8adb5", OUT, 0.01); }
      else { k.line(x, -0.2, x, 0.25, "#b8bdc4", 0.05); k.line(x - 0.08, 0.12, x + 0.08, 0.12, "#7a6a3a", 0.04); k.circ(x, 0.27, 0.03).fill("#7a6a3a"); }
    }
  } },
  { id: "banheira", name: "Banheira", cat: "moveis", tags: ["banho", "nobre"], size: [1.1, 2], draw: (k, w, h) => {
    k.wood(-w / 2 + 0.03, -h / 2 + 0.03, w - 0.06, h - 0.06, { base: "#8a5c36", dir: "v", planks: 5, r: 0.4 });
    k.rr(-w / 2 + 0.12, -h / 2 + 0.12, w - 0.24, h - 0.24, 0.35).fill(k.lin(0, -1, 0, 1, [[0, "#8ec6d8"], [1, "#4b8aa3"]]));
    k.c.save(); k.c.globalAlpha = 0.5; for (let i = 0; i < 3; i++) k.ell(k.rnd(-0.2, 0.2), k.rnd(-0.6, 0.6), 0.12, 0.05).stroke("#e8f6fb", 0.012); k.c.restore();
    k.line(-0.3, -h / 2 + 0.04, 0.3, -h / 2 + 0.04, "#3d4044", 0.05);
  } },
  { id: "bancada", name: "Bancada de trabalho", cat: "moveis", tags: ["oficina", "ferreiro", "carpinteiro"], size: [2, 1], wallAlign: true, draw: (k, w, h) => {
    tableTop(k, w, h, "#7a5232");
    k.line(-0.6, -0.1, -0.2, 0.15, "#8a8f96", 0.05); k.rr(-0.66, -0.17, 0.14, 0.1, 0.02).fs("#5a3a20");
    k.rr(0.15, -0.2, 0.35, 0.12, 0.02).fs(k.lit("#9aa0a8", 0, 0, 0.3, 0.1)); k.line(0.15, -0.14, 0.02, -0.14, "#6e4628", 0.04);
    k.circ(0.6, 0.2, 0.05).fs("#5d6066"); k.speckle(-0.8, -0.35, 1.6, 0.7, 30, "#c2a06a", 0.012, 0.5);
  } },
  { id: "vaso_planta", name: "Vaso com planta", cat: "moveis", tags: ["decoração", "jardim"], size: [0.7, 0.7], variants: 3, draw: (k) => {
    k.circ(0, 0, 0.28).fs(k.sphere(0, 0, 0.28, "#a35a32", 1.3, 0.6)); k.circ(0, 0, 0.22).fill("#3a2a1a");
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28 + k.rnd(-0.2, 0.2); k.ell(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.16, 0.06, a).fs(k.lin(0, -0.2, 0, 0.2, [[0, "#6aa046"], [1, "#2f5a22"]]), OUT, 0.012); }
  } },
  { id: "prato_comida", name: "Prato com comida", cat: "moveis", tags: ["taverna", "cozinha"], size: [0.4, 0.4], shadow: 0.4, draw: (k) => plate(k, 0, 0, 0.16, true) },
  { id: "livros", name: "Pilha de livros", cat: "moveis", tags: ["biblioteca", "estudo", "mago"], size: [0.6, 0.6], variants: 2, draw: (k) => { for (let i = 0; i < 4; i++) book(k, k.rnd(-0.08, 0.08), k.rnd(-0.08, 0.08), 0.42 - i * 0.04, 0.32 - i * 0.03, k.rnd(-0.6, 0.6), k.pick(BOOK_COLS)); } },
  { id: "tonel", name: "Tonel grande", cat: "moveis", tags: ["adega", "cervejaria"], size: [1.6, 1.6], draw: (k) => {
    const r = 0.76;
    k.circ(0, 0, r).fs(k.sphere(0, 0, r, "#7a4f2c", 1.2, 0.6));
    k.c.save(); k.circ(0, 0, r); k.c.clip(); k.c.strokeStyle = "#4a2e17"; k.c.lineWidth = 0.02; for (let i = -7; i <= 7; i++) { k.c.beginPath(); k.c.moveTo(i * 0.1, -r); k.c.lineTo(i * 0.1, r); k.c.stroke(); } k.c.restore();
    k.circ(0, 0, r - 0.04).stroke("#3d4044", 0.06); k.circ(0, 0, r * 0.7).stroke("#3d4044", 0.04);
  } },
];
