// Terrenos naturais (tile de 4x4 células).
import { hex, mixc, varyColor, smoothstep, clamp01, stampDisc, stampEllipse, stampLine, crack, blotch, grain, makeWorley, hash2 } from "./kit.js";

function baseNoise(t, P, a, b, c, { f1 = 3, f2 = 18, mix2 = 1, hAmp = 0.15 } = {}) {
  const S = t.w;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, f1, 5), n2 = P.fbm(u, v, f2, 3);
    let col = mixc(a, b, clamp01(0.5 + n1 * 1.1));
    col = mixc(col, c, clamp01(n2 * mix2));
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.5 + n1 * hAmp + n2 * 0.08;
  }
}

function blades(t, rnd, res, density, palette, len = 0.09, width = 0.011, angSpread = 1.2) {
  const S = t.w;
  const n = Math.round(((S * S) / (res * res)) * density);
  const pal = palette.map(hex);
  const lenPx = len * res, wPx = Math.max(0.6, width * res);
  for (let k = 0; k < n; k++) {
    const x = rnd() * S, y = rnd() * S;
    const a = -Math.PI / 2 + (rnd() - 0.5) * angSpread * 2;
    const l = lenPx * (0.5 + rnd() * 0.8);
    const col = varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: 0.15, hue: 0.04 });
    stampLine(t, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, wPx, { color: col, alpha: 0.85 });
    const i = (Math.floor(y) % S) * S + (Math.floor(x) % S);
    t.ht[i] = Math.min(1, t.ht[i] + 0.15);
  }
}

function grassGen(t, P, rnd, res, o) {
  baseNoise(t, P, hex(o.a), hex(o.b), hex(o.c), { f1: 3, f2: 14, mix2: 0.9 });
  // tufos mais escuros (sombra) e claros
  blotch(t, P, { freq: 6, oct: 3, amount: 0.22 });
  blades(t, rnd, res, o.density ?? 260, o.blades, o.len ?? 0.085, 0.012, 1.3);
  blades(t, rnd, res, (o.density ?? 260) * 0.25, o.light, 0.06, 0.01, 1.4);
  if (o.flowers) {
    const n = Math.round(((t.w * t.w) / (res * res)) * o.flowers);
    for (let k = 0; k < n; k++) stampDisc(t, rnd() * t.w, rnd() * t.w, Math.max(0.7, res * 0.012), { color: hex(o.flowerColors[Math.floor(rnd() * o.flowerColors.length)]), alpha: 0.9, height: 0.8 });
  }
  grain(t, 0.05, 9);
  return { bump: 1.3, ambient: 0.68, diffuse: 0.4 };
}

function pebblesOver(t, rnd, res, count, palette, rmin, rmax, height = 0.9) {
  const S = t.w;
  const n = Math.round(((S * S) / (res * res)) * count);
  const pal = palette.map(hex);
  for (let k = 0; k < n; k++) {
    const r = res * (rmin + rnd() * (rmax - rmin));
    const x = rnd() * S, y = rnd() * S;
    stampDisc(t, x + r * 0.25, y + r * 0.3, r * 1.1, { color: hex("#1a140e"), alpha: 0.35, soft: 0.9 });
    stampDisc(t, x, y, r, { color: varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: 0.18 }), alpha: 0.95, height, soft: 0.3 });
  }
}

function dirtGen(t, P, rnd, res, o) {
  baseNoise(t, P, hex(o.a), hex(o.b), hex(o.c), { f1: 4, f2: 22, mix2: 1.1, hAmp: 0.2 });
  blotch(t, P, { freq: 5, oct: 3, amount: 0.15 });
  pebblesOver(t, rnd, res, o.pebbles ?? 10, o.pebble || ["#8a7a66", "#6f6253", "#9c8b74"], 0.01, 0.03);
  if (o.cracks) for (let k = 0; k < o.cracks; k++) crack(t, rnd, rnd() * t.w, rnd() * t.w, res * (0.3 + rnd() * 0.5), rnd() * 6.28, Math.max(0.7, res * 0.008), hex("#2a2017"), 0.2);
  grain(t, 0.07, 4);
  return { bump: 1.8, ambient: 0.65, diffuse: 0.45 };
}

function sandGen(t, P, rnd, res, o) {
  const S = t.w;
  const a = hex(o.a), b = hex(o.b);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 3, 4);
    const rip = Math.sin((v * 22 + n1 * 3.2 + P.fbm(u, v, 6, 2) * 0.8) * Math.PI * 2);
    const col = mixc(a, b, clamp01(0.5 + n1 * 0.8 + rip * 0.06));
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.5 + rip * 0.08 + n1 * 0.1;
  }
  pebblesOver(t, rnd, res, 1.5, ["#b5a084", "#9d8a70"], 0.008, 0.016, 0.6);
  grain(t, 0.08, 5);
  return { bump: 1.2, ambient: 0.68, diffuse: 0.4 };
}

function snowGen(t, P, rnd, res) {
  const S = t.w;
  const a = hex("#f2f5f8"), b = hex("#c7d4e2"), c = hex("#ffffff");
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 3, 5), n2 = P.fbm(u, v, 20, 2);
    const col = mixc(mixc(b, a, clamp01(0.55 + n1 * 1.2)), c, clamp01(n2 * 0.6));
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.5 + n1 * 0.3;
  }
  const n = Math.round(((S * S) / (res * res)) * 30);
  for (let k = 0; k < n; k++) stampDisc(t, rnd() * S, rnd() * S, Math.max(0.5, res * 0.004), { color: [1, 1, 1], alpha: 0.9, soft: 0.2 });
  return { bump: 1.4, ambient: 0.72, diffuse: 0.32, spec: 0.08 };
}

function gravelGen(t, P, rnd, res, o) {
  baseNoise(t, P, hex(o.a), hex(o.b), hex(o.c), { f1: 4, f2: 20 });
  pebblesOver(t, rnd, res, o.count ?? 70, o.stones, 0.015, 0.045);
  pebblesOver(t, rnd, res, (o.count ?? 70) * 0.25, o.stones, 0.04, 0.07);
  grain(t, 0.06, 6);
  return { bump: 2.6, ambient: 0.6, diffuse: 0.52 };
}

function rockGroundGen(t, P, rnd, res, o) {
  const S = t.w;
  const n = Math.round((S / res) * (o.plates ?? 1.2));
  const W = makeWorley(n, n, o.seed || 41, 0.95);
  const a = hex(o.a), b = hex(o.b), crackC = hex(o.crack);
  const cache = new Map();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const c = W.at(u, v);
    let col = cache.get(c.id);
    if (!col) { col = mixc(a, b, hash2(c.id, 7, o.seed || 41) / 4294967296); cache.set(c.id, col); }
    const n1 = P.fbm(u, v, 8, 5), n2 = P.ridged(u, v, 5, 4);
    const edge = (c.f2 - c.f1) * n;
    const k = 0.85 + n1 * 0.2;
    let cc = [col[0] * k, col[1] * k, col[2] * k];
    const cr = smoothstep(o.crackW ?? 0.06, 0.0, edge) * (o.crackK ?? 1);
    cc = mixc(cc, crackC, cr * 0.8);
    t.r[i] = cc[0]; t.g[i] = cc[1]; t.b[i] = cc[2];
    t.ht[i] = 0.5 + n1 * 0.25 + n2 * 0.15 - cr * 0.3;
  }
  if (o.glow) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const g = smoothstep(0.92, 1, P.ridged(x / S, y / S, 6, 3));
      if (g > 0) t.blend(i, hex(o.glow), g);
    }
  }
  pebblesOver(t, rnd, res, o.pebbles ?? 6, o.pebble || ["#7b7670", "#5d5954"], 0.012, 0.035);
  grain(t, 0.07, 8);
  return { bump: 2.4, ambient: 0.6, diffuse: 0.5 };
}

function leavesGen(t, P, rnd, res, o) {
  baseNoise(t, P, hex(o.a), hex(o.b), hex(o.c), { f1: 4, f2: 16 });
  const S = t.w;
  const n = Math.round(((S * S) / (res * res)) * (o.leaves ?? 90));
  const pal = o.palette.map(hex);
  for (let k = 0; k < n; k++) {
    const x = rnd() * S, y = rnd() * S, ang = rnd() * Math.PI;
    const rx = res * (0.028 + rnd() * 0.022), ry = rx * (0.45 + rnd() * 0.2);
    stampEllipse(t, x + rx * 0.3, y + rx * 0.3, rx, ry, ang, { color: hex("#1d150c"), alpha: 0.3 });
    stampEllipse(t, x, y, rx, ry, ang, { color: varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: 0.18, hue: 0.06 }), alpha: 0.95, height: 0.75 });
  }
  const twigs = Math.round(((S * S) / (res * res)) * 6);
  for (let k = 0; k < twigs; k++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * 6.28, l = res * (0.08 + rnd() * 0.12);
    stampLine(t, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, Math.max(0.7, res * 0.012), { color: hex("#3e2b1b"), alpha: 0.9 });
  }
  grain(t, 0.06, 2);
  return { bump: 1.6, ambient: 0.64, diffuse: 0.46 };
}

function mossGen(t, P, rnd, res) {
  const S = t.w;
  const a = hex("#3f5a26"), b = hex("#5a7b31"), c = hex("#24321a"), d = hex("#6d8a3a");
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 6, 4), n2 = P.fbm(u, v, 24, 3), n3 = P.fbm(u + 0.37, v, 48, 2);
    const clump = smoothstep(-0.25, 0.35, n1 + n2 * 0.35);
    let col = mixc(c, mixc(a, b, clamp01(0.5 + n2 * 1.4)), clump);
    col = mixc(col, d, smoothstep(0.25, 0.6, n3) * clump * 0.6);
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.25 + clump * 0.45 + n2 * 0.12 + n3 * 0.06;
  }
  grain(t, 0.12, 12);
  return { bump: 2, ambient: 0.62, diffuse: 0.48 };
}

function iceGen(t, P, rnd, res) {
  const S = t.w;
  const a = hex("#bfe3f2"), b = hex("#8ec3dd"), c = hex("#eaf7fc");
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 3, 4), n2 = P.ridged(u, v, 4, 4);
    let col = mixc(b, a, clamp01(0.5 + n1));
    col = mixc(col, c, smoothstep(0.86, 1, n2) * 0.8);
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.5 + n1 * 0.05;
  }
  for (let k = 0; k < 10; k++) crack(t, rnd, rnd() * S, rnd() * S, res * (0.5 + rnd()), rnd() * 6.28, Math.max(0.6, res * 0.006), hex("#f6fdff"), 0.1);
  return { bump: 0.8, ambient: 0.72, diffuse: 0.3, spec: 0.35 };
}

function mudGen(t, P, rnd, res, o) {
  const S = t.w;
  const a = hex(o.a), b = hex(o.b), wet = hex(o.wet);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 3, 5), n2 = P.fbm(u, v, 14, 3);
    let col = mixc(a, b, clamp01(0.5 + n1 * 1.1));
    const puddle = smoothstep(0.18, 0.3, n1 + n2 * 0.2);
    const ridge = smoothstep(0.75, 0.95, P.ridged(u, v, 10, 3));
    col = mixc(col, wet, puddle * 0.85);
    col = mixc(col, mixc(a, [1, 1, 1], 0.12), ridge * (1 - puddle) * 0.5);
    t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
    t.ht[i] = 0.5 - puddle * 0.3 + n2 * 0.08 * (1 - puddle);
  }
  if (o.algae) {
    const n = Math.round(((S * S) / (res * res)) * 25);
    for (let k = 0; k < n; k++) stampDisc(t, rnd() * S, rnd() * S, res * (0.01 + rnd() * 0.02), { color: varyColor(hex(o.algae), rnd, { light: 0.2 }), alpha: 0.8 });
  }
  pebblesOver(t, rnd, res, 2, ["#4a3d30", "#3b3026"], 0.01, 0.025, 0.7);
  return { bump: 1.6, ambient: 0.62, diffuse: 0.46, spec: 0.2 };
}

export const TERRAIN = {
  grama: { name: "Grama", cells: 4, color: "#4f6b2c", gen: (t, P, rnd, res) => grassGen(t, P, rnd, res, { a: "#4d6a2a", b: "#3a5420", c: "#6a8a39", blades: ["#5d7f31", "#4a6a26", "#6e9338", "#3f5b20"], light: ["#86a64a", "#9bb55a"] }) },
  grama_florida: { name: "Grama com flores", cells: 4, color: "#557132", gen: (t, P, rnd, res) => grassGen(t, P, rnd, res, { a: "#527030", b: "#3b5622", c: "#6d8d3c", blades: ["#60832f", "#4b6c27", "#71963b"], light: ["#8aab4e"], flowers: 7, flowerColors: ["#f2e8a0", "#f5f5f5", "#d98bc4", "#f0c24f", "#8fb7f0"] }) },
  grama_seca: { name: "Grama seca", cells: 4, color: "#8a7f45", gen: (t, P, rnd, res) => grassGen(t, P, rnd, res, { a: "#857a42", b: "#6a6034", c: "#a09356", blades: ["#9b8c4c", "#7d7139", "#b2a25e", "#6f7a3a"], light: ["#c2b26c"] }) },
  terra: { name: "Terra", cells: 4, color: "#6e5640", gen: (t, P, rnd, res) => dirtGen(t, P, rnd, res, { a: "#6f5740", b: "#54412f", c: "#86705a", pebbles: 10 }) },
  terra_estrada: { name: "Estrada de terra", cells: 4, color: "#7d6547", gen: (t, P, rnd, res) => dirtGen(t, P, rnd, res, { a: "#7f6748", b: "#655037", c: "#957d5e", pebbles: 16, cracks: 3 }) },
  lama: { name: "Lama", cells: 4, color: "#4a3a2b", gen: (t, P, rnd, res) => mudGen(t, P, rnd, res, { a: "#4b3a2a", b: "#382b1f", wet: "#2c241c" }) },
  areia: { name: "Areia", cells: 4, color: "#c8ad7f", gen: (t, P, rnd, res) => sandGen(t, P, rnd, res, { a: "#cdb385", b: "#b0946a" }) },
  neve: { name: "Neve", cells: 4, color: "#e3eaf0", gen: (t, P, rnd, res) => snowGen(t, P, rnd, res) },
  cascalho: { name: "Cascalho", cells: 4, color: "#77706a", gen: (t, P, rnd, res) => gravelGen(t, P, rnd, res, { a: "#5d554c", b: "#4a433c", c: "#6e665c", stones: ["#8c857c", "#77716a", "#9a9286", "#6b655f", "#a39a8c"] }) },
  rocha: { name: "Chão de rocha", cells: 4, color: "#6f6c68", gen: (t, P, rnd, res) => rockGroundGen(t, P, rnd, res, { a: "#76726d", b: "#5f5c58", crack: "#2e2c2a", plates: 1.3 }) },
  folhas: { name: "Folhas caídas", cells: 4, color: "#5b4a2d", gen: (t, P, rnd, res) => leavesGen(t, P, rnd, res, { a: "#4b3d27", b: "#3a2f1e", c: "#5d5032", palette: ["#8a5a24", "#a8742c", "#6d4a22", "#7b6a2a", "#5e6b2a", "#9a3f1e"] }) },
  musgo: { name: "Musgo", cells: 4, color: "#45602a", gen: (t, P, rnd, res) => mossGen(t, P, rnd, res) },
  pedra_caverna: { name: "Chão de caverna", cells: 4, color: "#5a5048", gen: (t, P, rnd, res) => rockGroundGen(t, P, rnd, res, { a: "#5e544b", b: "#544b43", crack: "#2a241f", plates: 0.6, crackW: 0.03, crackK: 0.3, pebbles: 18, pebble: ["#6d625a", "#544b43", "#7a6f64"] }) },
  gelo: { name: "Gelo", cells: 4, color: "#a9d5ea", gen: (t, P, rnd, res) => iceGen(t, P, rnd, res) },
  pantano: { name: "Pântano", cells: 4, color: "#3f4128", gen: (t, P, rnd, res) => mudGen(t, P, rnd, res, { a: "#454530", b: "#333322", wet: "#2a3326", algae: "#5d7a2c" }) },
  rocha_vulcanica: { name: "Rocha vulcânica", cells: 4, color: "#2b2725", gen: (t, P, rnd, res) => rockGroundGen(t, P, rnd, res, { a: "#2e2a28", b: "#1f1c1b", crack: "#0d0b0a", plates: 1.1, glow: "#ff6a1a", pebble: ["#3a3532", "#26221f"] }) },
};
