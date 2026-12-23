// Rochas de caverna, cáusticas da água, variação de larga escala e padrões extras.
import { hex, mixc, varyColor, smoothstep, clamp01, stampDisc, stampLine, grain, makeWorley, hash2 } from "./kit.js";

function rockMass(t, P, rnd, res, o) {
  const S = t.w;
  const a = hex(o.a), b = hex(o.b), dk = hex(o.dark);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 3, 5);
    const n2 = P.fbm(u + 0.31, v + 0.17, 8, 4);
    const rg = P.ridged(u + n1 * 0.03, v + n2 * 0.03, 8, 5);
    const fine = P.fbm(u, v, 32, 3);
    const crk = P.ridged(u + n2 * 0.02, v + n1 * 0.02, 5, 3);
    const crack = smoothstep(0.93, 0.99, crk);
    const lump = 0.5 + n1 * 0.6 + n2 * 0.25;
    let col = mixc(a, b, clamp01(0.5 + n1 * 0.9 - n2 * 0.4));
    const k = 0.72 + rg * 0.32 + n2 * 0.1 + fine * 0.06;
    col = [col[0] * k, col[1] * k, col[2] * k];
    col = mixc(col, dk, clamp01(crack * 0.85 + smoothstep(0.35, 0.1, lump) * 0.35));
    if (o.glow) col = mixc(col, hex(o.glow), crack * smoothstep(-0.1, 0.3, n2) * 0.95);
    if (o.frost) col = mixc(col, hex(o.frost), smoothstep(0.1, 0.5, n1 + 0.15) * 0.35);
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.15 + lump * 0.25 + rg * 0.5 + fine * 0.12 - crack * 0.35;
  }
  // pedregulhos soltos
  const n = Math.round(((S * S) / (res * res)) * 3);
  for (let k2 = 0; k2 < n; k2++) { const r = res * (0.03 + rnd() * 0.06); stampDisc(t, rnd() * S, rnd() * S, r, { color: mixc(a, hex("#ffffff"), 0.06), alpha: 0.5, height: 0.9, soft: 0.5 }); }
  grain(t, 0.06, 13);
  return { bump: 4.2, ambient: 0.54, diffuse: 0.62 };
}

export const ROCKS = {
  rocha_cinza: { name: "Rocha cinza", cells: 4, color: "#3e3d3b", edge: "#0d0c0b", gen: (t, P, rnd, res) => rockMass(t, P, rnd, res, { a: "#4a4845", b: "#3a3937", dark: "#151414" }) },
  rocha_marrom: { name: "Rocha marrom (mina)", cells: 4, color: "#4a3c30", edge: "#120d09", gen: (t, P, rnd, res) => rockMass(t, P, rnd, res, { a: "#56463a", b: "#43362b", dark: "#18120d", seed: 93 }) },
  gelo_caverna: { name: "Caverna de gelo", cells: 4, color: "#6d8ea3", edge: "#1d2a33", gen: (t, P, rnd, res) => rockMass(t, P, rnd, res, { a: "#7b9cb2", b: "#5f7f95", dark: "#233440", frost: "#e6f6ff", seed: 95 }) },
  basalto: { name: "Basalto vulcânico", cells: 4, color: "#262322", edge: "#060505", gen: (t, P, rnd, res) => rockMass(t, P, rnd, res, { a: "#2c2928", b: "#1f1d1c", dark: "#080707", glow: "#ff5a14", seed: 97 }) },
  rocha_musgo: { name: "Rocha com musgo", cells: 4, color: "#3d4334", edge: "#0e100b", gen: (t, P, rnd, res) => rockMass(t, P, rnd, res, { a: "#4a4c44", b: "#3a3d35", dark: "#13150f", frost: "#4f6b2a", seed: 99 }) },
};

// Padrões extras (ferramenta de padrões)
function hayGen(t, P, rnd, res) {
  const S = t.w;
  const a = hex("#b89a52"), b = hex("#8f7536");
  for (let i = 0; i < S * S; i++) { const x = i % S, y = (i / S) | 0; const n = P.fbm(x / S, y / S, 6, 3); const c = mixc(b, a, clamp01(0.5 + n)); t.r[i] = c[0]; t.g[i] = c[1]; t.b[i] = c[2]; t.ht[i] = 0.4; }
  const n = Math.round(((S * S) / (res * res)) * 220);
  for (let k = 0; k < n; k++) {
    const x = rnd() * S, y = rnd() * S, ang = rnd() * Math.PI * 2, l = res * (0.06 + rnd() * 0.12);
    stampLine(t, x, y, x + Math.cos(ang) * l, y + Math.sin(ang) * l, Math.max(0.6, res * 0.007), { color: varyColor(mixc(a, hex("#e0c77a"), rnd()), rnd, { light: 0.2 }), alpha: 0.9 });
  }
  return { bump: 1.2, ambient: 0.66, diffuse: 0.42 };
}

function rubbleGen(t, P, rnd, res) {
  const S = t.w;
  const a = hex("#4a443d"), b = hex("#38332e");
  for (let i = 0; i < S * S; i++) { const x = i % S, y = (i / S) | 0; const n = P.fbm(x / S, y / S, 5, 4); const c = mixc(b, a, clamp01(0.5 + n)); t.r[i] = c[0]; t.g[i] = c[1]; t.b[i] = c[2]; t.ht[i] = 0.3 + n * 0.2; }
  const pal = ["#8c857a", "#7a746b", "#9b9285", "#6a655e"].map(hex);
  for (const [cnt, r0, r1] of [[40, 0.02, 0.05], [14, 0.05, 0.1], [4, 0.1, 0.16]]) {
    const n = Math.round(((S * S) / (res * res)) * cnt);
    for (let k = 0; k < n; k++) {
      const r = res * (r0 + rnd() * (r1 - r0)), x = rnd() * S, y = rnd() * S;
      stampDisc(t, x + r * 0.3, y + r * 0.35, r * 1.15, { color: hex("#14110e"), alpha: 0.45, soft: 0.9 });
      stampDisc(t, x, y, r, { color: varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: 0.15 }), alpha: 1, height: 1, soft: 0.25 });
    }
  }
  return { bump: 3, ambient: 0.6, diffuse: 0.52 };
}

function carpetGen(t, P, rnd, res, o) {
  const S = t.w;
  const a = hex(o.a), b = hex(o.b), g = hex(o.gold);
  const tile = res; // padrão repete por célula
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const lx = (x % tile) / tile - 0.5, ly = (y % tile) / tile - 0.5;
    const d = Math.abs(lx) + Math.abs(ly);
    const diamond = smoothstep(0.32, 0.3, d) - smoothstep(0.22, 0.2, d) * 0.6;
    const ring = smoothstep(0.03, 0, Math.abs(d - 0.38));
    let c = mixc(a, b, clamp01(diamond));
    c = mixc(c, g, ring * 0.8);
    const k = 0.92 + P.fbm(x / S, y / S, 32, 2) * 0.08;
    t.r[i] = c[0] * k; t.g[i] = c[1] * k; t.b[i] = c[2] * k; t.ht[i] = 0.5 + P.noise((x / S) * 128, (y / S) * 128, 128, 128) * 0.05;
  }
  return { bump: 0.8, ambient: 0.68, diffuse: 0.38 };
}

export const EXTRA_PATTERNS = {
  palha_chao: { name: "Feno espalhado", cells: 4, color: "#a88d4a", gen: (t, P, rnd, res) => hayGen(t, P, rnd, res) },
  escombros: { name: "Escombros", cells: 4, color: "#5a544c", gen: (t, P, rnd, res) => rubbleGen(t, P, rnd, res) },
  carpete_vermelho: { name: "Carpete vermelho", cells: 4, color: "#7a2324", gen: (t, P, rnd, res) => carpetGen(t, P, rnd, res, { a: "#7d2426", b: "#5c1718", gold: "#c9a44a" }) },
  carpete_azul: { name: "Carpete azul", cells: 4, color: "#283f73", gen: (t, P, rnd, res) => carpetGen(t, P, rnd, res, { a: "#2a4275", b: "#1c2d55", gold: "#d1b05a" }) },
};

// Cáusticas (linhas de luz na água): RGBA branco com alfa
export function causticsImage(S, P) {
  const out = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    const r = P.ridged(u + P.noise(u * 4, v * 4, 4, 4) * 0.02, v, 6, 3);
    const a = smoothstep(0.82, 0.98, r);
    const o = (y * S + x) * 4;
    out[o] = 255; out[o + 1] = 255; out[o + 2] = 255; out[o + 3] = a * 255;
  }
  return new ImageData(out, S, S);
}

// Variação de larga escala (cinza ~128) para quebrar repetição do terreno
export function macroImage(S, P) {
  const out = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = P.fbm(x / S, y / S, 3, 4);
    const g = 128 + n * 90;
    const o = (y * S + x) * 4;
    out[o] = g; out[o + 1] = g; out[o + 2] = g; out[o + 3] = 255;
  }
  return new ImageData(out, S, S);
}
