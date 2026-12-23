// Pisos de construção (tile de 4x4 células).
import { hex, mixc, varyColor, smoothstep, clamp01, stampDisc, crack, blotch, grain, mulberry32, makeWorley, hash2 } from "./kit.js";

// Divide cada fileira em peças com juntas desencontradas (tábuas, blocos, tijolos). Tudo com wrap.
export function rowLayout(S, rowH, rnd, lens, res, stagger = null) {
  const rows = Math.max(1, Math.round(S / rowH));
  const rh = S / rows;
  const out = [];
  for (let r = 0; r < rows; r++) {
    const pieces = [];
    let acc = 0;
    const L = [];
    while (acc < S * 0.999) {
      const l = lens[Math.floor(rnd() * lens.length)] * res;
      L.push(l); acc += l;
    }
    const k = S / acc;
    let pos = stagger != null ? (r % 2 ? stagger * res : 0) : rnd() * S;
    for (const l of L) { pieces.push({ x0: pos, len: l * k, id: r * 1000 + pieces.length }); pos += l * k; }
    // mapa x -> peça e distância à junta
    const idx = new Int16Array(Math.ceil(S)), dj = new Float32Array(Math.ceil(S)), fu = new Float32Array(Math.ceil(S));
    for (let p = 0; p < pieces.length; p++) {
      const pc = pieces[p];
      for (let d = 0; d < pc.len; d++) {
        const x = Math.floor(pc.x0 + d) % Math.ceil(S);
        idx[x] = p; dj[x] = Math.min(d, pc.len - d); fu[x] = d / pc.len;
      }
    }
    out.push({ y0: r * rh, rh, pieces, idx, dj, fu });
  }
  return out;
}

function planksGen(t, P, rnd, res, o) {
  const S = t.w;
  const rows = rowLayout(S, o.plankH * res, rnd, o.lens, res);
  const base = hex(o.base), dark = hex(o.dark), gapC = hex(o.gap);
  const colors = rows.map((r) => r.pieces.map(() => varyColor(mixc(base, dark, rnd() * o.mixDark), rnd, { light: 0.13, hue: 0.05 })));
  const offs = rows.map((r) => r.pieces.map(() => rnd()));
  const gap = Math.max(0.8, res * 0.012), jgap = Math.max(0.8, res * 0.012);
  const nRows = rows.length;
  for (let y = 0; y < S; y++) {
    const r = Math.min(nRows - 1, Math.floor(y / rows[0].rh));
    const row = rows[r];
    const vy = y - row.y0, v = vy / row.rh;
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const p = row.idx[x];
      const c = colors[r][p];
      const u = x / S + offs[r][p];
      const g1 = P.noise(u * 4, (y / S) * 96, 4, 96);
      const g2 = P.noise(u * 16, (y / S) * 256, 16, 256);
      const streak = Math.abs(Math.sin((y / S) * nRows * 9 + g1 * 4 + offs[r][p] * 20));
      let k = 0.9 + g1 * 0.08 + g2 * 0.05 - smoothstep(0.85, 1, 1 - streak) * 0.12;
      const wear = P.fbm(x / S, y / S, 6, 3);
      k *= 1 + wear * 0.08;
      t.r[i] = c[0] * k; t.g[i] = c[1] * k; t.b[i] = c[2] * k;
      const edgeV = Math.min(vy, row.rh - vy);
      const edgeJ = row.dj[x];
      let hv = smoothstep(0, res * 0.035, edgeV) * smoothstep(0, res * 0.03, edgeJ);
      hv = 0.55 + hv * 0.45 + g2 * 0.03;
      if (edgeV < gap || edgeJ < jgap) { t.r[i] = gapC[0]; t.g[i] = gapC[1]; t.b[i] = gapC[2]; hv = 0.1; }
      t.ht[i] = hv;
    }
  }
  // nós e pregos
  for (const row of rows) for (const pc of row.pieces) {
    if (rnd() < o.knots) {
      const kx = pc.x0 + pc.len * (0.2 + rnd() * 0.6), ky = row.y0 + row.rh * (0.3 + rnd() * 0.4);
      stampDisc(t, kx, ky, res * 0.03 + rnd() * res * 0.02, { color: mixc(dark, gapC, 0.4), alpha: 0.75, soft: 0.8 });
    }
    for (const fx of [res * 0.06, pc.len - res * 0.06]) for (const fv of [0.3, 0.7]) {
      stampDisc(t, pc.x0 + fx, row.y0 + row.rh * fv, Math.max(0.7, res * 0.011), { color: hex("#2a1d14"), alpha: 0.85, soft: 0.3 });
    }
  }
  return { bump: 2.2, ambient: 0.66, diffuse: 0.42 };
}

function stonesGen(t, P, rnd, res, o) {
  const S = t.w;
  const n = Math.max(2, Math.round((S / res) * o.density));
  const W = makeWorley(n, n, o.seed || 11, o.jitter ?? 0.85);
  const base = hex(o.base), mort = hex(o.mortar);
  const pal = (o.palette || [o.base]).map(hex);
  const cache = new Map();
  const mw = o.mortarW ?? 0.035;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const u = x / S, v = y / S;
    const wu = u + P.noise(u * 8, v * 8, 8, 8) * (o.warp ?? 0.004);
    const wv = v + P.noise(u * 8 + 3.1, v * 8, 8, 8) * (o.warp ?? 0.004);
    const c = W.at(((wu % 1) + 1) % 1, ((wv % 1) + 1) % 1);
    let col = cache.get(c.id);
    if (!col) { const hr = mulberry32(hash2(c.id, 3, o.seed || 5)); col = varyColor(pal[Math.floor(hr() * pal.length)], hr, { light: o.vary ?? 0.14, hue: 0.03 }); cache.set(c.id, col); }
    const edge = (c.f2 - c.f1) * n; // ~0 na junta
    const sn = P.fbm(u, v, 12, 3);
    const inStone = smoothstep(mw * 0.6, mw * 1.6, edge);
    const dome = o.dome ? Math.sqrt(clamp01(1 - (c.f1 * n * 1.25) ** 2)) * 0.35 : 0;
    const hv = inStone * (0.7 + dome) + sn * 0.05;
    const k = 0.88 + sn * 0.12;
    const sc = [col[0] * k, col[1] * k, col[2] * k];
    const mc = mixc(mort, base, 0.15 + sn * 0.1);
    const f = inStone;
    t.r[i] = mc[0] + (sc[0] - mc[0]) * f; t.g[i] = mc[1] + (sc[1] - mc[1]) * f; t.b[i] = mc[2] + (sc[2] - mc[2]) * f;
    t.ht[i] = hv;
    t.ao[i] = 0.75 + 0.25 * smoothstep(0, mw * 3, edge);
  }
  if (o.cracks) for (let k = 0; k < o.cracks; k++) crack(t, rnd, rnd() * S, rnd() * S, res * (0.2 + rnd() * 0.4), rnd() * 6.28, Math.max(0.8, res * 0.01), mixc(mort, hex("#000"), 0.4), 0.3);
  return { bump: o.bump ?? 2.4, ambient: 0.6, diffuse: 0.5 };
}

function tilesGen(t, P, rnd, res, o) {
  const S = t.w;
  const ts = o.tile * res; // px por ladrilho
  const n = Math.round(S / ts);
  const tsz = S / n;
  const grout = Math.max(0.8, res * (o.grout ?? 0.018));
  const cols = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const checker = o.checker ? (i + j) % 2 : 0;
    const base = hex(checker ? o.base2 : o.base);
    cols.push({ c: varyColor(base, rnd, { light: o.vary ?? 0.07, hue: 0.02 }), chip: rnd() < (o.chips ?? 0.15) ? Math.floor(rnd() * 4) : -1, checker, vo: rnd() * 10 });
  }
  const groutC = hex(o.groutColor || "#5b554c");
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const idx = y * S + x;
    const ti = Math.floor(x / tsz), tj = Math.floor(y / tsz);
    const lx = x - ti * tsz, ly = y - tj * tsz;
    const tile = cols[tj * n + ti];
    const e = Math.min(lx, ly, tsz - lx, tsz - ly);
    const u = x / S, v = y / S;
    let c = tile.c;
    let k = 0.94 + P.fbm(u, v, 16, 3) * 0.06;
    if (o.veins) {
      const vn = P.fbm(u, v, 3, 5);
      const vein = Math.abs(Math.sin((u * 7 + v * 5) * Math.PI + vn * 9 + tile.vo));
      const vv = smoothstep(0.93, 1, 1 - vein) * 0.6 + smoothstep(0.85, 1, 1 - Math.abs(Math.sin((u * 11 - v * 4) * Math.PI + vn * 13))) * 0.25;
      c = mixc(c, hex(tile.checker ? o.vein2 : o.vein), vv);
    }
    let hv = 0.6 + 0.4 * smoothstep(0, res * 0.04, e - grout);
    if (tile.chip >= 0) {
      const cx = tile.chip % 2 ? tsz : 0, cy = tile.chip > 1 ? tsz : 0;
      const dc = Math.hypot(lx - cx, ly - cy);
      if (dc < tsz * 0.12) { hv -= 0.25; k *= 0.85; }
    }
    t.r[idx] = c[0] * k; t.g[idx] = c[1] * k; t.b[idx] = c[2] * k;
    t.ht[idx] = hv;
    if (e < grout) { t.r[idx] = groutC[0]; t.g[idx] = groutC[1]; t.b[idx] = groutC[2]; t.ht[idx] = 0.2; }
  }
  return { bump: o.bump ?? 1.6, ambient: 0.66, diffuse: 0.42, spec: o.spec || 0 };
}

function ashlarGen(t, P, rnd, res, o) {
  const S = t.w;
  const rows = rowLayout(S, o.rowH * res, rnd, o.lens, res, o.stagger ?? null);
  const pal = o.palette.map(hex), mort = hex(o.mortar);
  const colors = rows.map((r) => r.pieces.map(() => varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: o.vary ?? 0.12, hue: 0.03 })));
  const mw = Math.max(0.8, res * (o.mortarW ?? 0.02));
  const moss = o.moss ? hex(o.moss) : null;
  const nRows = rows.length;
  for (let y = 0; y < S; y++) {
    const r = Math.min(nRows - 1, Math.floor(y / rows[0].rh));
    const row = rows[r];
    const vy = y - row.y0;
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const p = row.idx[x];
      const c = colors[r][p];
      const u = x / S, v = y / S;
      const sn = P.fbm(u, v, 10, 4);
      const e = Math.min(vy, row.rh - vy, row.dj[x]);
      const inS = smoothstep(mw, mw + res * (o.bevel ?? 0.04), e);
      const k = 0.9 + sn * 0.12;
      let col = [c[0] * k, c[1] * k, c[2] * k];
      if (e < mw * 1.2) {
        col = mixc(mort, mort, 0);
        if (moss && P.fbm(u, v, 6, 2) > 0.05) col = mixc(mort, moss, 0.75);
      }
      t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
      t.ht[i] = 0.25 + inS * (0.7 + sn * 0.06);
      t.ao[i] = 0.8 + 0.2 * smoothstep(0, mw * 4, e);
    }
  }
  if (o.cracks) for (let k = 0; k < o.cracks; k++) crack(t, rnd, rnd() * S, rnd() * S, res * (0.2 + rnd() * 0.35), rnd() * 6.28, Math.max(0.6, res * 0.006), mixc(mort, hex("#4a4a4a"), 0.35), 0.2);
  if (o.grime) blotch(t, P, { freq: 3, oct: 4, amount: o.grime });
  return { bump: o.bump ?? 2.2, ambient: 0.6, diffuse: 0.5 };
}

function earthGen(t, P, rnd, res, o) {
  const S = t.w;
  const a = hex(o.base), b = hex(o.dark), c2 = hex(o.light);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n1 = P.fbm(u, v, 4, 5), n2 = P.fbm(u, v, 24, 3);
    let c = mixc(a, b, clamp01(0.5 + n1 * 0.9));
    c = mixc(c, c2, clamp01(n2 * 1.2));
    t.r[i] = c[0]; t.g[i] = c[1]; t.b[i] = c[2];
    t.ht[i] = 0.5 + n1 * 0.15 + n2 * 0.12;
  }
  const pebbles = Math.round((S * S) / (res * res) * (o.pebbles ?? 6));
  for (let k = 0; k < pebbles; k++) {
    const r = res * (0.012 + rnd() * 0.025);
    stampDisc(t, rnd() * S, rnd() * S, r, { color: varyColor(hex(o.pebble || "#8b7d6b"), rnd, { light: 0.2 }), alpha: 0.9, height: 0.9, soft: 0.35 });
  }
  grain(t, 0.06, 3);
  return { bump: 1.6, ambient: 0.66, diffuse: 0.42 };
}

export const FLOORS = {
  tabuas: { name: "Tábuas de madeira", cells: 4, color: "#8a5a36", gen: (t, P, rnd, res) => planksGen(t, P, rnd, res, { plankH: 0.25, lens: [1, 1.5, 2, 2.5, 3], base: "#9a6a40", dark: "#6e4526", gap: "#2a1a10", mixDark: 0.5, knots: 0.18 }) },
  madeira_escura: { name: "Madeira escura", cells: 4, color: "#4f3423", gen: (t, P, rnd, res) => planksGen(t, P, rnd, res, { plankH: 0.2, lens: [1.5, 2, 3, 4], base: "#5e3d27", dark: "#3c2618", gap: "#150c07", mixDark: 0.6, knots: 0.12 }) },
  madeira_clara: { name: "Madeira clara", cells: 4, color: "#b98d5c", gen: (t, P, rnd, res) => planksGen(t, P, rnd, res, { plankH: 0.33, lens: [1, 2, 2, 3], base: "#c49a68", dark: "#a07448", gap: "#4a3221", mixDark: 0.35, knots: 0.22 }) },
  pedra_lajota: { name: "Lajotas de pedra", cells: 4, color: "#8c857a", gen: (t, P, rnd, res) => stonesGen(t, P, rnd, res, { density: 1.7, base: "#8f877b", palette: ["#948b7e", "#857e74", "#9b9284", "#7c766e", "#a09584"], mortar: "#3e3a35", mortarW: 0.05, cracks: 5, seed: 21 }) },
  paralelepipedo: { name: "Paralelepípedos", cells: 4, color: "#7a756e", gen: (t, P, rnd, res) => stonesGen(t, P, rnd, res, { density: 3.2, base: "#7d776f", palette: ["#857e75", "#6f6a63", "#8b8478", "#77706a", "#938a7c"], mortar: "#36322d", mortarW: 0.09, dome: true, bump: 3, vary: 0.18, seed: 33 }) },
  ladrilho: { name: "Ladrilhos de pedra", cells: 4, color: "#9a9285", gen: (t, P, rnd, res) => tilesGen(t, P, rnd, res, { tile: 1, base: "#a0978a", vary: 0.08, chips: 0.2, groutColor: "#4d4841" }) },
  ladrilho_pequeno: { name: "Ladrilhos pequenos", cells: 4, color: "#8f8a80", gen: (t, P, rnd, res) => tilesGen(t, P, rnd, res, { tile: 0.5, base: "#958f84", vary: 0.1, chips: 0.1, groutColor: "#45413b", grout: 0.015 }) },
  xadrez: { name: "Mármore xadrez", cells: 4, color: "#8a8580", gen: (t, P, rnd, res) => tilesGen(t, P, rnd, res, { tile: 1, checker: true, base: "#ddd6ca", base2: "#2c2a2f", vein: "#9c958c", vein2: "#57535c", veins: true, vary: 0.03, chips: 0.05, groutColor: "#6b665e", grout: 0.01, spec: 0.25, bump: 0.8 }) },
  marmore: { name: "Mármore branco", cells: 4, color: "#d8d2c6", gen: (t, P, rnd, res) => tilesGen(t, P, rnd, res, { tile: 2, base: "#e1dbcf", vein: "#a39a8b", veins: true, vary: 0.03, chips: 0, groutColor: "#9e978b", grout: 0.008, spec: 0.3, bump: 0.6 }) },
  tijolo_chao: { name: "Piso de tijolos", cells: 4, color: "#8e4f38", gen: (t, P, rnd, res) => ashlarGen(t, P, rnd, res, { rowH: 0.25, lens: [0.5], stagger: 0.25, palette: ["#9a5a40", "#8b4c35", "#a3654a", "#7f4430"], mortar: "#5f5650", mortarW: 0.016, bevel: 0.03, vary: 0.1 }) },
  pedra_masmorra: { name: "Pedra de masmorra", cells: 4, color: "#5d5f63", gen: (t, P, rnd, res) => ashlarGen(t, P, rnd, res, { rowH: 0.5, lens: [0.5, 0.75, 1, 1.25], palette: ["#64666b", "#585a5f", "#6d6c6a", "#55585e"], mortar: "#222223", mortarW: 0.025, moss: "#3d4a2b", cracks: 8, grime: 0.18, bevel: 0.05, vary: 0.1 }) },
  arenito: { name: "Arenito", cells: 4, color: "#b8956a", gen: (t, P, rnd, res) => ashlarGen(t, P, rnd, res, { rowH: 1, lens: [1, 1, 2], palette: ["#c09b6f", "#b38c61", "#c6a57a", "#a98258"], mortar: "#6e5a43", mortarW: 0.02, cracks: 4, grime: 0.12, bevel: 0.06 }) },
  terra_batida: { name: "Terra batida", cells: 4, color: "#6f5a44", gen: (t, P, rnd, res) => earthGen(t, P, rnd, res, { base: "#6f5a43", dark: "#4f3f2f", light: "#86705a", pebbles: 4 }) },
};
