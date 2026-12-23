// Masmorra, templo, cripta, armadilhas, escadas e decalques.
import { OUT, LW, sh, rgba } from "./kit.js";

const ST = "#8a847a", STD = "#5d5852";

function bone(k, x, y, len, ang, col = "#e6dcc3") {
  const c = k.c; c.save(); c.translate(x, y); c.rotate(ang);
  k.rr(-len / 2, -0.025, len, 0.05, 0.02).fs(col, OUT, 0.012);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.circ(sx * len / 2, sy * 0.03, 0.035).fs(col, OUT, 0.012);
  c.restore();
}
function skull(k, x, y, r = 0.12, ang = 0) {
  const c = k.c; c.save(); c.translate(x, y); c.rotate(ang);
  k.ell(0, 0, r, r * 1.15).fs(k.sphere(0, 0, r, "#e8dfc8", 1.15, 0.7), OUT, 0.015);
  k.ell(0, r * 0.95, r * 0.6, r * 0.35).fs("#ddd3ba", OUT, 0.012);
  k.circ(-r * 0.38, r * 0.25, r * 0.22).fill("#2a2118"); k.circ(r * 0.38, r * 0.25, r * 0.22).fill("#2a2118");
  c.restore();
}
function rune(k, x, y, s, col) {
  const c = k.c; c.save(); c.translate(x, y); c.strokeStyle = col; c.lineWidth = s * 0.12; c.lineCap = "round";
  const t = k.r();
  c.beginPath();
  if (t < 0.33) { c.moveTo(-s / 2, -s / 2); c.lineTo(0, s / 2); c.lineTo(s / 2, -s / 2); c.moveTo(-s / 3, 0); c.lineTo(s / 3, 0); }
  else if (t < 0.66) { c.moveTo(0, -s / 2); c.lineTo(0, s / 2); c.moveTo(0, -s / 4); c.lineTo(s / 2, -s / 2); c.moveTo(0, 0); c.lineTo(-s / 2, s / 4); }
  else { c.arc(0, 0, s / 2.5, 0.3, Math.PI * 1.6); c.moveTo(-s / 2, s / 2); c.lineTo(s / 2, -s / 2); }
  c.stroke(); c.restore();
}

export const DUNGEON = [
  { id: "pilar_redondo", name: "Pilar redondo", cat: "masmorra", tags: ["templo", "salão", "coluna"], size: [1, 1], blocks: true, draw: (k) => {
    k.circ(0, 0, 0.46).fs(k.lit(STD, -0.5, -0.5, 1, 1));
    k.circ(0, 0, 0.38).fs(k.sphere(0, 0, 0.38, ST, 1.35, 0.6));
    const c = k.c; c.save(); k.circ(0, 0, 0.38); c.clip(); c.strokeStyle = rgba("#000", 0.25); c.lineWidth = 0.012;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; c.beginPath(); c.moveTo(Math.cos(a) * 0.12, Math.sin(a) * 0.12); c.lineTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38); c.stroke(); }
    c.restore(); k.circ(0, 0, 0.14).stroke(rgba("#000", 0.3), 0.015);
  } },
  { id: "pilar_quadrado", name: "Pilar quadrado", cat: "masmorra", tags: ["castelo", "coluna"], size: [1, 1], blocks: true, draw: (k) => {
    k.rr(-0.46, -0.46, 0.92, 0.92, 0.03).fs(k.lit(STD, -0.5, -0.5, 1, 1));
    k.rr(-0.36, -0.36, 0.72, 0.72, 0.03).fs(k.lit(ST, -0.4, -0.4, 0.8, 0.8, 1.3, 0.7));
    k.line(-0.36, -0.36, 0.36, 0.36, rgba("#000", 0.12), 0.015); k.line(0.36, -0.36, -0.36, 0.36, rgba("#000", 0.12), 0.015);
  } },
  { id: "pilar_quebrado", name: "Pilar quebrado", cat: "masmorra", tags: ["ruína", "coluna"], size: [1.6, 1.6], blocks: true, draw: (k) => {
    k.circ(-0.15, -0.15, 0.42).fs(k.lit(STD, -0.6, -0.6, 1, 1));
    k.blob(-0.15, -0.15, 0.34, 0.2, 10).fs(k.sphere(-0.15, -0.15, 0.34, ST, 1.3, 0.6));
    k.c.save(); k.c.translate(0.35, 0.35); k.c.rotate(0.8); k.rr(-0.5, -0.2, 0.9, 0.4, 0.15).fs(k.lin(0, -0.2, 0, 0.2, [[0, sh(ST, 1.2)], [1, STD]])); k.c.restore();
    for (let i = 0; i < 6; i++) k.rock(k.rnd(-0.6, 0.6), k.rnd(0.1, 0.65), k.rnd(0.05, 0.1), ST);
  } },
  { id: "estatua", name: "Estátua", cat: "masmorra", tags: ["templo", "praça", "castelo"], size: [1, 1], blocks: true, variants: 2, draw: (k) => {
    k.rr(-0.46, -0.46, 0.92, 0.92, 0.04).fs(k.lit(STD, -0.5, -0.5, 1, 1));
    const st = "#a7a196";
    k.ell(0, 0.06, 0.36, 0.2).fs(k.sphere(0, 0.06, 0.36, st, 1.25, 0.6));
    k.ell(-0.3, 0.12, 0.08, 0.16, 0.3).fs(k.sphere(-0.3, 0.12, 0.1, st, 1.2, 0.6)); k.ell(0.3, 0.12, 0.08, 0.16, -0.3).fs(k.sphere(0.3, 0.12, 0.1, st, 1.2, 0.6));
    k.circ(0, 0, 0.15).fs(k.sphere(0, 0, 0.15, st, 1.35, 0.6));
    if (k.r() < 0.5) k.line(0.32, -0.3, 0.32, 0.4, "#8a8378", 0.05); else k.circ(-0.05, 0.28, 0.12).fs(k.sphere(-0.05, 0.28, 0.12, "#9a9488", 1.2, 0.6));
  } },
  { id: "estatua_grande", name: "Estátua grande", cat: "masmorra", tags: ["praça", "templo"], size: [2, 2], blocks: true, draw: (k) => {
    k.rr(-0.95, -0.95, 1.9, 1.9, 0.06).fs(k.lit(STD, -1, -1, 2, 2));
    k.rr(-0.75, -0.75, 1.5, 1.5, 0.05).fs(k.lit(ST, -0.75, -0.75, 1.5, 1.5));
    const st = "#b3ad a0".replace(" ", "");
    k.ell(0, 0.1, 0.6, 0.34).fs(k.sphere(0, 0.1, 0.6, st, 1.25, 0.6));
    k.ell(-0.52, 0.22, 0.14, 0.3, 0.3).fs(k.sphere(-0.52, 0.22, 0.2, st, 1.2, 0.6)); k.ell(0.55, 0.0, 0.14, 0.32, -0.9).fs(k.sphere(0.55, 0, 0.2, st, 1.2, 0.6));
    k.line(0.7, -0.4, 0.7, 0.6, "#8a8378", 0.07);
    k.circ(0, 0, 0.25).fs(k.sphere(0, 0, 0.25, st, 1.35, 0.6));
  } },
  { id: "altar", name: "Altar", cat: "masmorra", tags: ["templo", "ritual", "capela"], size: [2, 1], colorable: "#6a1e2e", wallAlign: true, light: { radius: 3, color: "#ffc070", intensity: 0.6 }, draw: (k, w, h) => {
    const col = k.tint("#6a1e2e");
    k.rr(-w / 2, -h / 2, w, h, 0.05).fs(k.lit("#9a9488", -1, -0.5, 2, 1));
    k.rr(-w / 2 + 0.08, -h / 2 + 0.08, w - 0.16, h - 0.16, 0.03).stroke(rgba("#000", 0.25), 0.02);
    k.rr(-0.4, -h / 2 + 0.02, 0.8, h - 0.04, 0.02).fs(col, sh(col, 0.5), 0.02);
    k.rr(-0.4, h / 2 - 0.18, 0.8, 0.1, 0.01).fill("#c9a03a");
    for (const x of [-0.75, 0.75]) { k.circ(x, 0, 0.06).fs("#efe6cf", OUT, 0.01); k.glow(x, 0, 0.3, "#ffb347", 0.5); k.circ(x, 0, 0.022).fill("#ffd66b"); }
    k.circ(0, 0, 0.12).fs(k.sphere(0, 0, 0.12, "#c9a03a", 1.5, 0.6));
  } },
  { id: "sarcofago", name: "Sarcófago", cat: "masmorra", tags: ["cripta", "tumba"], size: [1.1, 2.2], blocks: false, draw: (k, w, h) => {
    k.rr(-w / 2, -h / 2, w, h, 0.12).fs(k.lit("#8f8a80", -0.5, -1, 1, 2));
    k.rr(-w / 2 + 0.1, -h / 2 + 0.1, w - 0.2, h - 0.2, 0.1).fs(k.lit("#a39e93", -0.5, -1, 1, 2), rgba("#000", 0.35), 0.02);
    const st = "#b0ab9f";
    k.circ(0, -h / 2 + 0.42, 0.18).fs(k.sphere(0, -h / 2 + 0.42, 0.18, st, 1.3, 0.6));
    k.rr(-0.28, -h / 2 + 0.6, 0.56, 1.0, 0.12).fs(k.sphere(0, 0, 0.6, st, 1.2, 0.6));
    k.line(0, -h / 2 + 0.66, 0, h / 2 - 0.4, "#8a8579", 0.04); k.line(-0.14, -0.05, 0.14, -0.05, "#8a8579", 0.035);
  } },
  { id: "caixao", name: "Caixão", cat: "masmorra", tags: ["cripta", "funeral"], size: [0.8, 2], draw: (k, w, h) => {
    k.poly([[-0.22, -h / 2], [0.22, -h / 2], [0.38, -h / 2 + 0.5], [0.26, h / 2], [-0.26, h / 2], [-0.38, -h / 2 + 0.5]]).fs(k.lit("#5a3a22", -0.4, -1, 0.8, 2));
    k.line(0, -h / 2 + 0.2, 0, h / 2 - 0.2, rgba("#000", 0.3), 0.02); k.line(-0.15, -h / 2 + 0.55, 0.15, -h / 2 + 0.55, "#c9a03a", 0.04); k.line(0, -h / 2 + 0.4, 0, -h / 2 + 0.75, "#c9a03a", 0.04);
  } },
  { id: "ossos", name: "Pilha de ossos", cat: "masmorra", tags: ["cripta", "covil", "caverna"], size: [1, 1], shadow: 0.5, variants: 3, draw: (k) => {
    for (let i = 0; i < 9; i++) bone(k, k.rnd(-0.3, 0.3), k.rnd(-0.3, 0.3), k.rnd(0.2, 0.38), k.rnd(0, 6.28));
    skull(k, k.rnd(-0.1, 0.1), k.rnd(-0.1, 0.1), 0.11, k.rnd(-1, 1));
  } },
  { id: "cranio", name: "Crânio", cat: "masmorra", tags: ["cripta", "decoração"], size: [0.4, 0.4], shadow: 0.5, draw: (k) => skull(k, 0, 0, 0.13, 0) },
  { id: "esqueleto", name: "Esqueleto caído", cat: "masmorra", tags: ["cripta", "aventureiro"], size: [1, 2], shadow: 0.4, variants: 2, draw: (k, w, h) => {
    skull(k, 0, -0.75, 0.13, Math.PI);
    k.line(0, -0.6, 0, 0.2, "#e6dcc3", 0.04);
    for (let i = 0; i < 5; i++) { const y = -0.5 + i * 0.1; k.c.beginPath(); k.c.ellipse(0, y, 0.2 - i * 0.012, 0.04, 0, 0, Math.PI * 2); k.stroke("#e6dcc3", 0.025); }
    bone(k, -0.32, -0.3, 0.38, 1.2); bone(k, 0.32, -0.25, 0.38, -1.0 + k.rnd(-0.4, 0.4));
    k.ell(0, 0.25, 0.15, 0.09).fs("#e6dcc3", OUT, 0.012);
    bone(k, -0.14, 0.6, 0.6, 1.45); bone(k, 0.16, 0.58, 0.6, 1.7 + k.rnd(-0.2, 0.2));
  } },
  { id: "correntes", name: "Correntes / grilhões", cat: "masmorra", tags: ["prisão", "tortura"], size: [1, 1], shadow: 0.5, draw: (k) => {
    let x = -0.4, y = -0.3, a = 0.4;
    for (let i = 0; i < 9; i++) { k.ell(x, y, 0.07, 0.04, a).stroke("#6a6e74", 0.025); x += Math.cos(a) * 0.09; y += Math.sin(a) * 0.09; a += k.rnd(-0.5, 0.6); }
    k.circ(x, y, 0.09).stroke("#55595e", 0.04); k.circ(-0.42, -0.32, 0.05).fs("#3a3d42");
  } },
  { id: "jaula", name: "Jaula", cat: "masmorra", tags: ["prisão", "covil"], size: [1.6, 1.6], draw: (k, w) => {
    const s = w / 2 - 0.05;
    k.rr(-s, -s, 2 * s, 2 * s, 0.03).fill(rgba("#000", 0.25));
    k.c.strokeStyle = "#4d5157"; k.c.lineWidth = 0.035;
    for (let i = 0; i <= 8; i++) { const t = -s + (2 * s * i) / 8; k.c.beginPath(); k.c.moveTo(t, -s); k.c.lineTo(t, s); k.c.stroke(); }
    k.rr(-s, -s, 2 * s, 2 * s, 0.03).stroke("#2a2d31", 0.07);
    k.line(-s, 0, s, 0, "#3a3d42", 0.05); k.line(0, -s, 0, s, "#3a3d42", 0.05);
  } },
  { id: "espinhos", name: "Armadilha de espinhos", cat: "masmorra", tags: ["armadilha"], size: [1, 1], shadow: 0.3, layer: 100, draw: (k) => {
    k.rr(-0.48, -0.48, 0.96, 0.96, 0.03).fs("#2a2724", "#111", 0.03);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = -0.36 + i * 0.24, y = -0.36 + j * 0.24; k.poly([[x, y - 0.09], [x + 0.08, y + 0.07], [x - 0.08, y + 0.07]]).fs(k.lin(x - 0.08, y - 0.09, x + 0.08, y + 0.07, [[0, "#c9ced6"], [1, "#4d5157"]]), "#151617", 0.012); }
  } },
  { id: "buraco", name: "Fosso / buraco", cat: "masmorra", tags: ["armadilha", "caverna"], size: [1.4, 1.4], shadow: 0, layer: 100, draw: (k) => {
    k.blob(0, 0, 0.62, 0.18, 14).fs(k.rad(0, 0, 0, 0.62, [[0, "#000"], [0.7, "#0d0b09"], [1, "#2a241e"]]), "#0a0806", 0.05);
    for (let i = 0; i < 8; i++) { const a = k.rnd(0, 6.28); k.rock(Math.cos(a) * 0.62, Math.sin(a) * 0.62, k.rnd(0.04, 0.08), "#6a645c"); }
  } },
  { id: "alcapao", name: "Alçapão", cat: "masmorra", tags: ["passagem", "porão"], size: [1, 1], shadow: 0.2, layer: 100, draw: (k) => {
    k.wood(-0.45, -0.45, 0.9, 0.9, { base: "#6e4628", planks: 4, dir: "v", r: 0.03 });
    k.line(-0.45, -0.2, 0.45, -0.2, "#3d4044", 0.05); k.line(-0.45, 0.2, 0.45, 0.2, "#3d4044", 0.05);
    k.circ(0.25, 0, 0.08).stroke("#55595e", 0.03);
  } },
  { id: "grade_chao", name: "Grade no chão", cat: "masmorra", tags: ["esgoto", "prisão"], size: [1, 1], shadow: 0, layer: 100, draw: (k) => {
    k.rr(-0.45, -0.45, 0.9, 0.9, 0.03).fs("#0b0a09", "#3a3d42", 0.05);
    k.c.strokeStyle = "#5a5e64"; k.c.lineWidth = 0.05; for (let i = -3; i <= 3; i++) { k.c.beginPath(); k.c.moveTo(i * 0.12, -0.43); k.c.lineTo(i * 0.12, 0.43); k.c.stroke(); }
  } },
  { id: "escada_pedra", name: "Escada de pedra (desce)", cat: "masmorra", tags: ["escada", "passagem"], size: [1, 2], shadow: 0, layer: 100, draw: (k, w, h) => {
    const n = 7;
    for (let i = 0; i < n; i++) { const y = -h / 2 + (h * i) / n; const v = 1 - i / n; k.rr(-w / 2, y, w, h / n + 0.01, 0.01).fs(k.lin(0, y, 0, y + h / n, [[0, `rgb(${120 * v + 20},${114 * v + 18},${106 * v + 16})`], [1, `rgb(${90 * v + 12},${85 * v + 10},${80 * v + 9})`]]), rgba("#000", 0.6), 0.015); }
    k.rr(-w / 2, -h / 2, w, h, 0.01).stroke();
  } },
  { id: "escada_madeira", name: "Escada de madeira (sobe)", cat: "masmorra", tags: ["escada", "taverna", "casa"], size: [1, 2], draw: (k, w, h) => {
    const n = 7;
    k.rr(-w / 2, -h / 2, 0.08, h, 0.01).fs("#5a3a20"); k.rr(w / 2 - 0.08, -h / 2, 0.08, h, 0.01).fs("#5a3a20");
    for (let i = 0; i < n; i++) { const y = -h / 2 + (h * i) / n + 0.02; const v = 0.75 + (i / n) * 0.35; k.wood(-w / 2 + 0.05, y, w - 0.1, h / n - 0.04, { base: sh("#8a5c36", v), r: 0.01 }); }
  } },
  { id: "escada_espiral", name: "Escada em espiral", cat: "masmorra", tags: ["escada", "torre"], size: [2, 2], draw: (k) => {
    const n = 12, R = 0.92;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const v = 0.5 + (i / n) * 0.6;
      k.c.beginPath(); k.c.moveTo(0, 0); k.c.arc(0, 0, R, a0, a1); k.c.closePath();
      k.fs(`rgb(${130 * v | 0},${122 * v | 0},${112 * v | 0})`, rgba("#000", 0.6), 0.015);
    }
    k.circ(0, 0, R).stroke(OUT, 0.04); k.circ(0, 0, 0.18).fs(k.sphere(0, 0, 0.18, "#8a847a"));
  } },
  { id: "braseiro", name: "Braseiro", cat: "luz", tags: ["templo", "fogo", "luz"], size: [1, 1], light: { radius: 5, color: "#ff9a40", intensity: 1 }, draw: (k) => {
    k.circ(0, 0, 0.4).fs(k.sphere(0, 0, 0.4, "#4a4d52", 1.4, 0.5));
    k.circ(0, 0, 0.32).fill("#1d1410");
    for (let i = 0; i < 9; i++) { const x = k.rnd(-0.2, 0.2), y = k.rnd(-0.2, 0.2); k.circ(x, y, 0.06).fill(k.pick(["#ff6a00", "#c43c00", "#ffb000"])); }
    k.flame(0, 0, 0.2);
  } },
  { id: "circulo_magico", name: "Círculo mágico", cat: "masmorra", tags: ["ritual", "mago", "decalque"], size: [3, 3], layer: 100, shadow: 0, colorable: "#8a5cff", light: { radius: 3, color: "#a98aff", intensity: 0.4 }, draw: (k, w) => {
    const col = k.tint("#8a5cff"), R = w / 2 - 0.1;
    const c = k.c;
    c.save(); c.globalCompositeOperation = "lighter";
    k.circ(0, 0, R).fill(k.rad(0, 0, R * 0.2, R, [[0, rgba(col, 0.0)], [0.85, rgba(col, 0.18)], [1, rgba(col, 0)]]));
    c.restore();
    k.circ(0, 0, R).stroke(col, 0.05); k.circ(0, 0, R - 0.18).stroke(col, 0.03); k.circ(0, 0, R * 0.45).stroke(col, 0.035);
    c.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5; const x = Math.cos(a) * (R - 0.18), y = Math.sin(a) * (R - 0.18); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); k.stroke(col, 0.035);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rune(k, Math.cos(a) * (R - 0.09), Math.sin(a) * (R - 0.09), 0.1, col); }
    k.glow(0, 0, R * 0.5, col, 0.25);
  } },
  { id: "runas", name: "Runas no chão", cat: "masmorra", tags: ["ritual", "decalque"], size: [1, 1], layer: 100, shadow: 0, colorable: "#5ad1ff", draw: (k) => { const col = k.tint("#5ad1ff"); for (let i = 0; i < 4; i++) rune(k, k.rnd(-0.3, 0.3), k.rnd(-0.3, 0.3), k.rnd(0.12, 0.2), col); k.glow(0, 0, 0.5, col, 0.2); } },
  { id: "sangue", name: "Mancha de sangue", cat: "masmorra", tags: ["decalque", "tortura"], size: [1, 1], layer: 100, shadow: 0, variants: 3, draw: (k) => {
    k.blob(0, 0, 0.3, 0.45, 13).fill(rgba("#5a0a0a", 0.85));
    for (let i = 0; i < 8; i++) { const a = k.rnd(0, 6.28), d = k.rnd(0.3, 0.46); k.circ(Math.cos(a) * d, Math.sin(a) * d, k.rnd(0.02, 0.05)).fill(rgba("#5a0a0a", 0.8)); }
    k.blob(-0.06, -0.06, 0.12, 0.3, 8).fill(rgba("#8a1a1a", 0.6));
  } },
  { id: "rachadura", name: "Rachaduras no chão", cat: "masmorra", tags: ["decalque", "ruína"], size: [1.5, 1.5], layer: 100, shadow: 0, variants: 3, draw: (k) => {
    const c = k.c; c.strokeStyle = rgba("#0d0b09", 0.85); c.lineCap = "round";
    const br = (x, y, a, len, wd) => { if (len < 0.08 || wd < 0.006) return; const nx = x + Math.cos(a) * len * 0.35, ny = y + Math.sin(a) * len * 0.35; c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); br(nx, ny, a + k.rnd(-0.5, 0.5), len * 0.75, wd * 0.8); if (k.r() < 0.35) br(nx, ny, a + k.pick([-1, 1]) * k.rnd(0.5, 1.1), len * 0.5, wd * 0.6); };
    for (let i = 0; i < 3; i++) br(0, 0, k.rnd(0, 6.28), 0.8, 0.035);
  } },
  { id: "teia", name: "Teia de aranha", cat: "masmorra", tags: ["decalque", "covil", "abandonado"], size: [1.5, 1.5], layer: 700, shadow: 0, draw: (k, w) => {
    const c = k.c, x0 = -w / 2, y0 = -w / 2;
    c.strokeStyle = rgba("#e8e8e8", 0.55); c.lineWidth = 0.012;
    const n = 7;
    for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(a) * w, y0 + Math.sin(a) * w); c.stroke(); }
    for (let r = 0.2; r < w; r += 0.18) { c.beginPath(); for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); const rr = r * (1 - 0.08 * Math.sin(i * 2)); const x = x0 + Math.cos(a) * rr, y = y0 + Math.sin(a) * rr; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); }
  } },
  { id: "escombros", name: "Escombros", cat: "masmorra", tags: ["ruína", "caverna"], size: [1, 1], variants: 3, draw: (k) => { for (let i = 0; i < 9; i++) k.rock(k.rnd(-0.32, 0.32), k.rnd(-0.32, 0.32), k.rnd(0.05, 0.13), k.pick(["#8a847a", "#7a746b", "#958e82"])); } },
  { id: "escombros_grande", name: "Escombros grandes", cat: "masmorra", tags: ["ruína", "desabamento"], size: [2, 2], blocks: true, variants: 2, draw: (k) => {
    for (let i = 0; i < 4; i++) k.rock(k.rnd(-0.45, 0.45), k.rnd(-0.45, 0.45), k.rnd(0.22, 0.35), k.pick(["#8a847a", "#7a746b"]));
    for (let i = 0; i < 14; i++) k.rock(k.rnd(-0.85, 0.85), k.rnd(-0.85, 0.85), k.rnd(0.05, 0.12), k.pick(["#8a847a", "#958e82", "#6f6a62"]));
  } },
  { id: "tesouro", name: "Pilha de ouro", cat: "masmorra", tags: ["tesouro", "covil", "dragão"], size: [1.2, 1.2], light: null, draw: (k) => {
    k.blob(0, 0, 0.5, 0.2, 12).fill(k.sphere(0, 0, 0.5, "#c99a2a", 1.4, 0.55));
    for (let i = 0; i < 40; i++) { const a = k.rnd(0, 6.28), d = 0.5 * Math.sqrt(k.r()); const x = Math.cos(a) * d, y = Math.sin(a) * d; k.circ(x, y, 0.045).fs(k.sphere(x, y, 0.045, "#e8b938", 1.6, 0.6), "#6b4c0f", 0.008); }
    for (let i = 0; i < 4; i++) { const x = k.rnd(-0.3, 0.3), y = k.rnd(-0.3, 0.3); k.poly([[x, y - 0.06], [x + 0.05, y], [x, y + 0.06], [x - 0.05, y]]).fs(k.pick(["#e03a3a", "#3ae0a8", "#4a6ae0", "#c04ae0"]), OUT, 0.01); }
    k.glow(0, 0, 0.8, "#ffd36b", 0.25);
  } },
  { id: "fonte", name: "Fonte", cat: "vila", tags: ["praça", "jardim", "templo"], size: [2.4, 2.4], blocks: false, draw: (k, w) => {
    const R = w / 2 - 0.05;
    k.circ(0, 0, R).fs(k.lit("#9a9488", -R, -R, 2 * R, 2 * R));
    k.circ(0, 0, R - 0.18).fill(k.rad(0, 0, 0, R, [[0, "#7fc3d6"], [1, "#2f6f8a"]]));
    k.c.save(); k.c.globalAlpha = 0.5; for (let r = 0.3; r < R - 0.2; r += 0.2) k.circ(0, 0, r).stroke("#d6f0f7", 0.012); k.c.restore();
    k.circ(0, 0, 0.32).fs(k.lit("#a8a296", -0.3, -0.3, 0.6, 0.6)); k.circ(0, 0, 0.18).fs(k.sphere(0, 0, 0.18, "#8ac8da", 1.4, 0.7));
    k.circ(0, 0, R).stroke(OUT, 0.035); k.circ(0, 0, R - 0.18).stroke(rgba("#000", 0.35), 0.02);
  } },
  { id: "poco", name: "Poço", cat: "vila", tags: ["vila", "praça", "fazenda"], size: [1.6, 1.6], blocks: true, draw: (k) => {
    const R = 0.72;
    k.circ(0, 0, R).fs(k.lit("#8f897e", -R, -R, 2 * R, 2 * R));
    const c = k.c; c.save(); k.circ(0, 0, R); c.clip(); c.strokeStyle = rgba("#000", 0.4); c.lineWidth = 0.02;
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; c.beginPath(); c.moveTo(Math.cos(a) * 0.48, Math.sin(a) * 0.48); c.lineTo(Math.cos(a) * R, Math.sin(a) * R); c.stroke(); } c.restore();
    k.circ(0, 0, 0.48).fs(k.rad(0, 0, 0, 0.48, [[0, "#0b1418"], [1, "#1f2d33"]]));
    k.line(-0.8, 0, 0.8, 0, "#5a3a20", 0.1); k.rr(-0.1, -0.12, 0.2, 0.24, 0.03).fs("#7a5232");
    k.circ(0, 0, R).stroke(OUT, 0.035);
  } },
  { id: "alavanca", name: "Alavanca", cat: "masmorra", tags: ["mecanismo", "armadilha"], size: [0.5, 0.5], draw: (k) => { k.rr(-0.18, -0.12, 0.36, 0.24, 0.03).fs(k.lit("#55595e", -0.2, -0.1, 0.4, 0.2)); k.line(0, 0, 0.12, -0.2, "#6e4628", 0.05); k.circ(0.12, -0.2, 0.05).fs("#a33"); } },
  { id: "lapide", name: "Lápide", cat: "masmorra", tags: ["cemitério", "exterior"], size: [0.9, 0.45], variants: 3, draw: (k, w, h) => {
    k.rr(-w / 2 + 0.03, -h / 2 + 0.03, w - 0.06, h - 0.06, 0.15).fs(k.lit(k.pick(["#8f8a80", "#7d786f", "#9a958a"]), -0.4, -0.2, 0.8, 0.4));
    k.c.save(); k.c.globalAlpha = 0.4; k.line(-0.2, 0, 0.2, 0, "#2a2724", 0.02); k.line(0, -0.1, 0, 0.1, "#2a2724", 0.02); k.c.restore();
    if (k.r() < 0.5) k.speckle(-0.4, -0.18, 0.8, 0.36, 10, "#4f6b2a", 0.025, 0.6);
  } },
];
