// Faixas de parede vistas de cima (comprimento 2 células x espessura) e telhados.
import { hex, mixc, varyColor, smoothstep, clamp01, stampDisc, grain, makeWorley, mulberry32, hash2 } from "./kit.js";

function stripRows(W, H, nRows, rnd, lens, res, alt = true) {
  const rows = [];
  const rh = H / nRows;
  for (let r = 0; r < nRows; r++) {
    const L = [];
    let acc = 0;
    while (acc < W * 0.999) { const l = lens[Math.floor(rnd() * lens.length)] * res; L.push(l); acc += l; }
    const k = W / acc;
    let pos = alt && r % 2 ? (L[0] * k) / 2 : rnd() * res * 0.2;
    const idx = new Int16Array(W), dj = new Float32Array(W);
    L.forEach((l, p) => {
      const lk = l * k;
      for (let d = 0; d < lk; d++) { const x = Math.floor(pos + d) % W; idx[x] = p; dj[x] = Math.min(d, lk - d); }
      pos += lk;
    });
    rows.push({ y0: r * rh, rh, n: L.length, idx, dj });
  }
  return rows;
}

function blockWall(t, P, rnd, res, o) {
  const W = t.w, H = t.h;
  const rows = stripRows(W, H, o.rows, rnd, o.lens, res, true);
  const pal = o.palette.map(hex), mort = hex(o.mortar);
  const cols = rows.map((r) => Array.from({ length: r.n }, () => varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: o.vary ?? 0.12, hue: 0.03 })));
  const mw = Math.max(0.8, res * (o.mortarW ?? 0.014));
  for (let y = 0; y < H; y++) {
    const r = Math.min(rows.length - 1, Math.floor(y / rows[0].rh));
    const row = rows[r];
    const vy = y - row.y0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = cols[r][row.idx[x]];
      const u = x / W, v = y / H;
      const sn = P.fbm(u, v * (H / W), 8, 4);
      const e = Math.min(vy, row.rh - vy, row.dj[x]);
      const inS = smoothstep(mw, mw + res * (o.bevel ?? 0.025), e);
      const k = 0.9 + sn * 0.14;
      let col = [c[0] * k, c[1] * k, c[2] * k];
      if (e < mw) col = mort;
      t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
      t.ht[i] = 0.2 + inS * (0.75 + sn * 0.08);
      t.ao[i] = 0.8 + 0.2 * smoothstep(0, mw * 3, e);
    }
  }
  return { bump: o.bump ?? 2.4, ambient: 0.62, diffuse: 0.5, wrapY: false };
}

function woodWall(t, P, rnd, res, o) {
  const W = t.w, H = t.h;
  const rows = stripRows(W, H, o.rows, rnd, o.lens, res, true);
  const base = hex(o.base), dark = hex(o.dark), gapC = hex(o.gap);
  const cols = rows.map((r) => Array.from({ length: r.n }, () => varyColor(mixc(base, dark, rnd() * 0.5), rnd, { light: 0.12 })));
  for (let y = 0; y < H; y++) {
    const r = Math.min(rows.length - 1, Math.floor(y / rows[0].rh));
    const row = rows[r];
    const vy = y - row.y0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = cols[r][row.idx[x]];
      const u = x / W;
      const g = P.noise(u * 4, (y / H) * 24, 4, 24) * 0.6 + P.noise(u * 16, (y / H) * 64, 16, 64) * 0.4;
      const streak = Math.abs(Math.sin(y * 0.9 + g * 5 + r * 3));
      const k = 0.88 + g * 0.1 - smoothstep(0.9, 1, 1 - streak) * 0.1;
      const e = Math.min(vy, row.rh - vy, row.dj[x]);
      let col = [c[0] * k, c[1] * k, c[2] * k];
      let hv = 0.4 + 0.6 * smoothstep(0, res * 0.03, e);
      if (e < Math.max(0.7, res * 0.008)) { col = gapC; hv = 0.1; }
      t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
      t.ht[i] = hv;
    }
  }
  return { bump: 2, ambient: 0.64, diffuse: 0.46, wrapY: false };
}

function rockWall(t, P, rnd, res, o) {
  const W = t.w, H = t.h;
  const nx = Math.max(2, Math.round((W / res) * o.density)), ny = Math.max(1, Math.round((H / res) * o.density));
  const Wr = makeWorley(nx, ny, 17, 0.95);
  const pal = o.palette.map(hex), dark = hex(o.mortar);
  const cache = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = x / W, v = y / H;
    const c = Wr.at(u, v, W / res, H / res);
    let col = cache.get(c.id);
    if (!col) { const hr = mulberry32(hash2(c.id, 5, 17)); col = varyColor(pal[Math.floor(hr() * pal.length)], hr, { light: 0.15 }); cache.set(c.id, col); }
    const edge = (c.f2 - c.f1) * o.density;
    const sn = P.fbm(u, v * (H / W), 10, 4);
    const inS = smoothstep(0.02, 0.15, edge);
    const k = 0.85 + sn * 0.2;
    t.r[i] = col[0] * k * (0.6 + 0.4 * inS) + dark[0] * (1 - inS) * 0.4;
    t.g[i] = col[1] * k * (0.6 + 0.4 * inS) + dark[1] * (1 - inS) * 0.4;
    t.b[i] = col[2] * k * (0.6 + 0.4 * inS) + dark[2] * (1 - inS) * 0.4;
    t.ht[i] = 0.2 + inS * 0.6 + sn * 0.2;
  }
  return { bump: 3, ambient: 0.58, diffuse: 0.55, wrapY: false };
}

function palisade(t, P, rnd, res, o) {
  const W = t.w, H = t.h;
  const d = H; // diâmetro do tronco = espessura
  const n = Math.max(1, Math.round(W / d));
  const step = W / n;
  const bark = hex("#3d2a1a"), wood = hex("#a27a4f"), woodD = hex("#7d5a37");
  // fundo escuro entre troncos
  for (let i = 0; i < W * H; i++) { t.r[i] = 0.12; t.g[i] = 0.09; t.b[i] = 0.06; t.ht[i] = 0; }
  for (let k = 0; k < n; k++) {
    const cx = step * (k + 0.5) + (rnd() - 0.5) * step * 0.08, cy = H / 2 + (rnd() - 0.5) * H * 0.06;
    const r = (Math.min(step, H) / 2) * (0.92 + rnd() * 0.08);
    const ring = rnd() * 10;
    for (let y = 0; y < H; y++) for (let dx = -Math.ceil(r) - 1; dx <= Math.ceil(r) + 1; dx++) {
      const x = ((Math.floor(cx) + dx) % W + W) % W;
      const dd = Math.hypot(Math.floor(cx) + dx + 0.5 - cx, y + 0.5 - cy) / r;
      if (dd > 1) continue;
      const i = y * W + x;
      const rings = 0.5 + 0.5 * Math.sin(dd * 22 + ring + P.noise(dx * 0.05, y * 0.05) * 2);
      let col = dd > 0.86 ? bark : mixc(woodD, wood, rings * 0.5 + 0.3);
      t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2];
      t.ht[i] = Math.sqrt(1 - dd * dd) * 0.8;
    }
  }
  return { bump: 2.2, ambient: 0.62, diffuse: 0.5, wrapY: false };
}

export const WALLS = {
  pedra: { name: "Pedra", thick: 0.28, outline: "#16120f", color: "#7f786e", gen: (t, P, rnd, res) => blockWall(t, P, rnd, res, { rows: 1, lens: [0.22, 0.3, 0.36, 0.42], palette: ["#8a8378", "#7b756c", "#958c7f", "#6f6a63"], mortar: "#2f2b27" }) },
  pedra_escura: { name: "Pedra escura", thick: 0.32, outline: "#0b0a0a", color: "#4f5054", gen: (t, P, rnd, res) => blockWall(t, P, rnd, res, { rows: 1, lens: [0.3, 0.4, 0.5], palette: ["#55575c", "#4a4c51", "#5e5e60", "#46484d"], mortar: "#1a1a1c", bevel: 0.03 }) },
  tijolo: { name: "Tijolos", thick: 0.24, outline: "#1d0f0a", color: "#8d4a34", gen: (t, P, rnd, res) => blockWall(t, P, rnd, res, { rows: 2, lens: [0.24], palette: ["#9a5238", "#8a4630", "#a65d41", "#7d3f2b"], mortar: "#6d625a", mortarW: 0.012, bevel: 0.015, bump: 1.8 }) },
  madeira: { name: "Madeira", thick: 0.2, outline: "#1a100a", color: "#7a5536", gen: (t, P, rnd, res) => woodWall(t, P, rnd, res, { rows: 2, lens: [1, 1.5, 2], base: "#86603d", dark: "#5f4128", gap: "#24170e" }) },
  marmore: { name: "Mármore", thick: 0.28, outline: "#3d3a35", color: "#d6d0c4", gen: (t, P, rnd, res) => blockWall(t, P, rnd, res, { rows: 1, lens: [0.6, 0.8, 1], palette: ["#ded8cc", "#d2ccc0", "#e6e0d5"], mortar: "#8f897e", mortarW: 0.008, bevel: 0.02, vary: 0.05, bump: 1.2 }) },
  rocha: { name: "Rocha bruta", thick: 0.36, outline: "#100e0c", color: "#5f5a54", gen: (t, P, rnd, res) => rockWall(t, P, rnd, res, { density: 3.2, palette: ["#66605a", "#58534d", "#706962", "#4f4a45"], mortar: "#1c1916" }) },
  enxaimel: { name: "Enxaimel (vila)", thick: 0.22, outline: "#1a120c", color: "#5a3f2a", gen: (t, P, rnd, res) => woodWall(t, P, rnd, res, { rows: 1, lens: [1, 1.5], base: "#5f4430", dark: "#47311f", gap: "#1c120b" }) },
  palicada: { name: "Paliçada", thick: 0.42, outline: "#140d07", color: "#7a5a3a", gen: (t, P, rnd, res) => palisade(t, P, rnd, res, {}) },
};

// ---- Telhados: tile 2x2 células, fileiras ao longo de x, caimento para +y ----
function roofRows(t, P, rnd, res, o) {
  const W = t.w, H = t.h;
  const rh = o.rowH * res;
  const nRows = Math.max(1, Math.round(H / rh));
  const rowH = H / nRows;
  const pal = o.palette.map(hex);
  for (let r = 0; r < nRows; r++) {
    const tw = o.tileW * res;
    const n = Math.max(1, Math.round(W / tw));
    const tws = W / n;
    const off = r % 2 ? tws / 2 : 0;
    const cols = Array.from({ length: n }, () => varyColor(pal[Math.floor(rnd() * pal.length)], rnd, { light: o.vary ?? 0.12, hue: 0.03 }));
    for (let y = Math.floor(r * rowH); y < Math.min(H, Math.floor((r + 1) * rowH) + 1); y++) {
      const v = (y - r * rowH) / rowH; // 0 topo (cumeeira) .. 1 beirada da fileira
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const xx = (x + off) % W;
        const k = Math.floor(xx / tws), lx = (xx - k * tws) / tws; // 0..1 dentro da telha
        const c = cols[k % n];
        const sn = P.fbm(x / W, y / H, 8, 3);
        let col, hv, ao = 1;
        if (o.type === "barrel") {
          const cyl = Math.sqrt(clamp01(1 - (lx * 2 - 1) ** 2));
          hv = cyl * 0.7 + v * 0.25;
          col = mulAdd(c, 0.75 + cyl * 0.3 + sn * 0.08);
          ao = 0.65 + 0.35 * smoothstep(0, 0.2, v);
        } else if (o.type === "thatch") {
          const nStr = Math.max(8, Math.round(W / Math.max(1.6, res * 0.012)));
          const strand = 0.5 + 0.5 * Math.sin((x * Math.PI * 2 * nStr) / W + P.noise((x / W) * 64, (y / H) * 8, 64, 8) * 6);
          col = mulAdd(c, 0.75 + strand * 0.25 + sn * 0.1);
          hv = 0.4 + v * 0.45 + strand * 0.1;
          ao = 0.6 + 0.4 * smoothstep(0, 0.35, v);
        } else {
          const edgeX = Math.min(lx, 1 - lx) * tws;
          const gap = edgeX < Math.max(0.7, res * 0.008);
          col = gap ? hex(o.gap) : mulAdd(c, 0.85 + sn * 0.12 + (o.grain ? Math.sin(x * 0.8 + sn * 6) * 0.05 : 0));
          hv = gap ? 0.1 : 0.35 + v * 0.55;
          ao = 0.62 + 0.38 * smoothstep(0, 0.25, v);
          if (v > 0.93) { hv += 0.05; }
        }
        t.r[i] = col[0]; t.g[i] = col[1]; t.b[i] = col[2]; t.ht[i] = hv; t.ao[i] = ao;
      }
    }
  }
  grain(t, 0.05, 31);
  return { bump: o.bump ?? 2, ambient: 0.62, diffuse: 0.48 };
}
const mulAdd = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export const ROOFS = {
  telha: { name: "Telha de barro", cells: 2, color: "#9c4a2f", gen: (t, P, rnd, res) => roofRows(t, P, rnd, res, { type: "barrel", rowH: 0.2, tileW: 0.16, palette: ["#a8553a", "#97492f", "#b56446", "#8a4128"] }) },
  ardosia: { name: "Ardósia", cells: 2, color: "#4a5260", gen: (t, P, rnd, res) => roofRows(t, P, rnd, res, { type: "flat", rowH: 0.16, tileW: 0.22, palette: ["#4d5563", "#434a57", "#555e6c", "#3e4450"], gap: "#1c1f25" }) },
  madeira: { name: "Telhas de madeira", cells: 2, color: "#6b4a31", gen: (t, P, rnd, res) => roofRows(t, P, rnd, res, { type: "flat", rowH: 0.18, tileW: 0.2, palette: ["#73503a", "#654530", "#7d5b41", "#5a3e2a"], gap: "#22170f", grain: true }) },
  palha: { name: "Palha", cells: 2, color: "#a68a4c", gen: (t, P, rnd, res) => roofRows(t, P, rnd, res, { type: "thatch", rowH: 0.3, tileW: 2, palette: ["#ad9250", "#9c8045", "#b89c5c"], vary: 0.05, bump: 1.6 }) },
};
