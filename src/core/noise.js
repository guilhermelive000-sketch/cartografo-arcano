// Ruído procedural repetível (tileable) para gerar texturas sem emendas.
import { mulberry32, hash2 } from "./rng.js";

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export function makePerlin(seed = 1) {
  const rnd = mulberry32(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const gx = new Float32Array(256), gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const a = rnd() * Math.PI * 2;
    gx[i] = Math.cos(a); gy[i] = Math.sin(a);
  }
  // Ruído de gradiente com período (px, py) inteiro ≤ 256: repete sem emenda.
  function noise(x, y, px = 256, py = 256) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py;
    const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const h00 = perm[perm[x0] + y0], h10 = perm[perm[x1] + y0];
    const h01 = perm[perm[x0] + y1], h11 = perm[perm[x1] + y1];
    const n00 = gx[h00] * xf + gy[h00] * yf;
    const n10 = gx[h10] * (xf - 1) + gy[h10] * yf;
    const n01 = gx[h01] * xf + gy[h01] * (yf - 1);
    const n11 = gx[h11] * (xf - 1) + gy[h11] * (yf - 1);
    const u = fade(xf), v = fade(yf);
    const a = n00 + (n10 - n00) * u, b = n01 + (n11 - n01) * u;
    return (a + (b - a) * v) * 1.41; // ~[-1, 1]
  }
  // fbm repetível: u,v em [0,1) da textura; freq = nº de células de ruído por tile (inteiro)
  function fbm(u, v, freq = 4, oct = 4, gain = 0.5, lac = 2) {
    let sum = 0, amp = 1, norm = 0, f = freq;
    for (let o = 0; o < oct; o++) {
      const per = Math.min(256, Math.round(f));
      sum += amp * noise(u * per, v * per, per, per);
      norm += amp; amp *= gain; f *= lac;
    }
    return sum / norm; // ~[-1, 1]
  }
  // ruído "rugoso" (ridged) para rachaduras e veios
  function ridged(u, v, freq = 4, oct = 4) {
    let sum = 0, amp = 1, norm = 0, f = freq;
    for (let o = 0; o < oct; o++) {
      const per = Math.min(256, Math.round(f));
      sum += amp * (1 - Math.abs(noise(u * per, v * per, per, per)));
      norm += amp; amp *= 0.5; f *= 2;
    }
    return sum / norm; // [0,1]
  }
  // ruído para coordenadas de mundo (não repetível), útil para bordas orgânicas
  function world(x, y, oct = 3) {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let o = 0; o < oct; o++) {
      sum += amp * noise(x * f, y * f, 256, 256);
      norm += amp; amp *= 0.5; f *= 2;
    }
    return sum / norm;
  }
  return { noise, fbm, ridged, world };
}

// Worley (células de Voronoi) repetível: n x m pontos por tile.
export function makeWorley(cellsX, cellsY, seed = 1, jitter = 0.9) {
  const ptsX = new Float32Array(cellsX * cellsY);
  const ptsY = new Float32Array(cellsX * cellsY);
  for (let j = 0; j < cellsY; j++) {
    for (let i = 0; i < cellsX; i++) {
      const h1 = hash2(i, j, seed) / 4294967296;
      const h2 = hash2(i + 913, j + 271, seed) / 4294967296;
      ptsX[j * cellsX + i] = (i + 0.5 + (h1 - 0.5) * jitter) / cellsX;
      ptsY[j * cellsX + i] = (j + 0.5 + (h2 - 0.5) * jitter) / cellsY;
    }
  }
  const out = { f1: 0, f2: 0, id: 0, id2: 0, dx: 0, dy: 0 };
  // u,v em [0,1). Distâncias em unidades do tile (corrigidas pela razão de aspecto do tile pelo chamador).
  function at(u, v, sx = 1, sy = 1) {
    const ci = Math.floor(u * cellsX), cj = Math.floor(v * cellsY);
    let f1 = 1e9, f2 = 1e9, id = 0, id2 = 0, bdx = 0, bdy = 0;
    for (let dj = -2; dj <= 2; dj++) {
      for (let di = -2; di <= 2; di++) {
        let i = ci + di, j = cj + dj, ox = 0, oy = 0;
        if (i < 0) { i += cellsX; ox = -1; } else if (i >= cellsX) { i -= cellsX; ox = 1; }
        if (j < 0) { j += cellsY; oy = -1; } else if (j >= cellsY) { j -= cellsY; oy = 1; }
        const k = j * cellsX + i;
        const dx = (ptsX[k] + ox - u) * sx, dy = (ptsY[k] + oy - v) * sy;
        const d = dx * dx + dy * dy;
        if (d < f1) { f2 = f1; id2 = id; f1 = d; id = k; bdx = dx; bdy = dy; }
        else if (d < f2) { f2 = d; id2 = k; }
      }
    }
    out.f1 = Math.sqrt(f1); out.f2 = Math.sqrt(f2); out.id = id; out.id2 = id2; out.dx = bdx; out.dy = bdy;
    return out;
  }
  return { at, cellsX, cellsY };
}

export const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
