// Geometria 2D: pontos [x,y], anéis (sem repetir o 1º ponto), polígonos [externo, ...buracos],
// multipolígonos [polígono, ...]. Unidade = 1 célula da grade.
import pc from "polygon-clipping";

export const EPS = 1e-7;
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const len = (a) => Math.hypot(a[0], a[1]);
export const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
export const perp = (a) => [-a[1], a[0]];
export const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const rotP = (p, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
export const round = (v, q = 1 / 64) => Math.round(v / q) * q;

export function distPointSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = a[0] + dx * t, y = a[1] + dy * t;
  return { d: Math.hypot(p[0] - x, p[1] - y), t, x, y };
}

export function segIntersect(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < EPS) return null;
  const t = cross(sub(c, a), s) / den;
  const u = cross(sub(c, a), r) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, p: [a[0] + r[0] * t, a[1] + r[1] * t] };
}

export function ringArea(ring) {
  let a = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function pointInRing(pt, ring) {
  let inside = false;
  const x = pt[0], y = pt[1];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function pointInPoly(pt, poly) {
  if (!poly.length || !pointInRing(pt, poly[0])) return false;
  for (let i = 1; i < poly.length; i++) if (pointInRing(pt, poly[i])) return false;
  return true;
}

export function pointInMulti(pt, mp) {
  for (const poly of mp) if (pointInPoly(pt, poly)) return true;
  return false;
}

export function bboxOfPoints(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1];
    if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1];
  }
  return { x0, y0, x1, y1 };
}

export function bboxOfMulti(mp) {
  let b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const poly of mp) for (const ring of poly) b = unionBox(b, bboxOfPoints(ring));
  return b;
}

export const unionBox = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
export const boxesOverlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
export const growBox = (b, m) => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });
export const boxValid = (b) => b && isFinite(b.x0) && b.x1 >= b.x0 && b.y1 >= b.y0;

export function rectRing(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}
export function ellipseRing(cx, cy, rx, ry, n = 48) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

// --- Booleanas (polygon-clipping) ---
function openRing(r) {
  const n = r.length;
  if (n > 1 && r[0][0] === r[n - 1][0] && r[0][1] === r[n - 1][1]) return r.slice(0, n - 1);
  return r;
}
function roundMulti(mp, q = 1 / 256) {
  const out = [];
  for (const poly of mp) {
    const np = [];
    for (const ring of poly) {
      const nr = [];
      for (const p of openRing(ring)) {
        const x = round(p[0], q), y = round(p[1], q);
        const last = nr[nr.length - 1];
        if (!last || Math.abs(last[0] - x) > EPS || Math.abs(last[1] - y) > EPS) nr.push([x, y]);
      }
      if (nr.length > 2 && Math.abs(nr[0][0] - nr[nr.length - 1][0]) < EPS && Math.abs(nr[0][1] - nr[nr.length - 1][1]) < EPS) nr.pop();
      if (nr.length >= 3 && Math.abs(ringArea(nr)) > 1e-4) np.push(removeCollinear(nr));
    }
    if (np.length && np[0].length >= 3) out.push(np);
  }
  return out;
}
export function removeCollinear(ring, eps = 1e-6) {
  const out = [];
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[(i - 1 + n) % n], b = ring[i], c = ring[(i + 1) % n];
    if (Math.abs(cross(sub(b, a), sub(c, b))) > eps) out.push(b);
  }
  return out.length >= 3 ? out : ring;
}
const asPC = (mp) => mp.map((poly) => poly.map((ring) => ring.map((p) => [p[0], p[1]])));
export function union(...mps) {
  const list = mps.filter((m) => m && m.length);
  if (!list.length) return [];
  if (list.length === 1) return roundMulti(list[0]);
  return roundMulti(pc.union(...list.map(asPC)));
}
export function difference(a, ...bs) {
  const list = bs.filter((m) => m && m.length);
  if (!a || !a.length) return [];
  if (!list.length) return roundMulti(a);
  return roundMulti(pc.difference(asPC(a), ...list.map(asPC)));
}
export function intersection(a, b) {
  if (!a?.length || !b?.length) return [];
  return roundMulti(pc.intersection(asPC(a), asPC(b)));
}
export const multiArea = (mp) => mp.reduce((s, poly) => s + poly.reduce((t, r, i) => t + (i === 0 ? 1 : -1) * Math.abs(ringArea(r)), 0), 0);

// --- Curvas ---
export function catmullRom(points, closed = false, spacing = 0.2) {
  const n = points.length;
  if (n < 3) return points.map((p) => [p[0], p[1]]);
  const out = [];
  const get = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const steps = Math.max(2, Math.ceil(dist(p1, p2) / spacing));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  if (!closed) out.push([points[n - 1][0], points[n - 1][1]]);
  return out;
}

export function chaikin(pts, iterations = 2, closed = true) {
  let cur = pts;
  for (let k = 0; k < iterations; k++) {
    const out = [];
    const n = cur.length;
    const lim = closed ? n : n - 1;
    if (!closed) out.push(cur[0]);
    for (let i = 0; i < lim; i++) {
      const a = cur[i], b = cur[(i + 1) % n];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(cur[n - 1]);
    cur = out;
  }
  return cur;
}

export function simplify(pts, tol = 0.02, closed = false) {
  if (pts.length < 4) return pts.slice();
  const sq = tol * tol;
  const rdp = (s, e, out) => {
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const r = distPointSeg(pts[i], pts[s], pts[e]);
      const d2 = r.d * r.d;
      if (d2 > maxD) { maxD = d2; idx = i; }
    }
    if (maxD > sq && idx > 0) { rdp(s, idx, out); out.push(pts[idx]); rdp(idx, e, out); }
  };
  if (!closed) {
    const out = [pts[0]];
    rdp(0, pts.length - 1, out);
    out.push(pts[pts.length - 1]);
    return out;
  }
  // anel fechado: divide no ponto mais distante do primeiro
  let far = 0, fd = 0;
  for (let i = 1; i < pts.length; i++) { const d = dist(pts[0], pts[i]); if (d > fd) { fd = d; far = i; } }
  const a = pts.slice(0, far + 1), b = pts.slice(far).concat([pts[0]]);
  const sa = simplify(a, tol, false), sb = simplify(b, tol, false);
  return sa.slice(0, -1).concat(sb.slice(0, -1));
}

export function polylineLength(pts, closed = false) {
  let l = 0;
  for (let i = 0; i < pts.length - 1; i++) l += dist(pts[i], pts[i + 1]);
  if (closed && pts.length > 2) l += dist(pts[pts.length - 1], pts[0]);
  return l;
}

// Amostra pontos ao longo da polilinha com espaçamento fixo; devolve {p, ang, s}
export function samplePolyline(pts, spacing, closed = false, offset = 0) {
  const out = [];
  const segs = [];
  const n = pts.length;
  const lim = closed ? n : n - 1;
  for (let i = 0; i < lim; i++) segs.push([pts[i], pts[(i + 1) % n]]);
  let total = 0;
  for (const [a, b] of segs) total += dist(a, b);
  if (total <= 0) return out;
  let s = offset, acc = 0, si = 0;
  while (s <= total + 1e-9 && si < segs.length) {
    const [a, b] = segs[si];
    const l = dist(a, b);
    if (s > acc + l && si < segs.length - 1) { acc += l; si++; continue; }
    const t = l > 0 ? Math.min(1, (s - acc) / l) : 0;
    out.push({ p: lerpP(a, b, t), ang: Math.atan2(b[1] - a[1], b[0] - a[0]), s });
    s += spacing;
  }
  return out;
}

// Deslocamentos com junta em meia-esquadria para faixas de parede/caminho.
// Retorna arrays L e R (mesma quantidade de pontos), à esquerda/direita do sentido.
export function miterOffsets(pts, closed, half, limit = 3) {
  const n = pts.length;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    const cur = pts[i];
    let d1 = i === 0 && !closed ? norm(sub(next, cur)) : norm(sub(cur, prev));
    let d2 = i === n - 1 && !closed ? norm(sub(cur, prev)) : norm(sub(next, cur));
    const n1 = perp(d1), n2 = perp(d2);
    let m = norm(add(n1, n2));
    let k = dot(m, n1);
    if (Math.abs(k) < 1 / limit) k = Math.sign(k || 1) / limit;
    const off = half / k;
    L.push([cur[0] + m[0] * off, cur[1] + m[1] * off]);
    R.push([cur[0] - m[0] * off, cur[1] - m[1] * off]);
  }
  return { L, R };
}

// Polígono de visibilidade (luz bloqueada por paredes). segs: [[ax,ay,bx,by], ...]
export function visibilityPolygon(o, segs, radius) {
  const angles = [];
  const r2 = radius * 1.05;
  const near = [];
  for (const s of segs) {
    const minX = Math.min(s[0], s[2]), maxX = Math.max(s[0], s[2]);
    const minY = Math.min(s[1], s[3]), maxY = Math.max(s[1], s[3]);
    if (maxX < o[0] - r2 || minX > o[0] + r2 || maxY < o[1] - r2 || minY > o[1] + r2) continue;
    const d = distPointSeg(o, [s[0], s[1]], [s[2], s[3]]).d;
    if (d > r2) continue;
    near.push(s);
    for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) {
      const a = Math.atan2(y - o[1], x - o[0]);
      angles.push(a - 0.0004, a, a + 0.0004);
    }
  }
  const N = 48;
  for (let i = 0; i < N; i++) angles.push(-Math.PI + (i / N) * Math.PI * 2);
  angles.sort((a, b) => a - b);
  const poly = [];
  let lastA = -10;
  for (const a of angles) {
    if (a - lastA < 1e-6) continue;
    lastA = a;
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = radius;
    for (const s of near) {
      const ex = s[2] - s[0], ey = s[3] - s[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const fx = s[0] - o[0], fy = s[1] - o[1];
      const t = (fx * ey - fy * ex) / den;
      const u = (fx * dy - fy * dx) / den;
      if (t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t;
    }
    poly.push([o[0] + dx * best, o[1] + dy * best]);
  }
  return poly;
}

// Segmentos colineares compartilhados entre dois multipolígonos (para portas entre salas).
export function sharedEdges(a, b, eps = 0.03) {
  const res = [];
  const edges = (mp) => {
    const out = [];
    for (const poly of mp) for (const ring of poly) for (let i = 0; i < ring.length; i++) out.push([ring[i], ring[(i + 1) % ring.length]]);
    return out;
  };
  const ea = edges(a), eb = edges(b);
  for (const [p, q] of ea) {
    const d = sub(q, p), L = len(d);
    if (L < EPS) continue;
    const u = [d[0] / L, d[1] / L];
    for (const [r, s] of eb) {
      const dr = distLine(r, p, u), ds = distLine(s, p, u);
      if (dr > eps || ds > eps) continue;
      const tr = dot(sub(r, p), u), ts = dot(sub(s, p), u);
      const lo = Math.max(0, Math.min(tr, ts)), hi = Math.min(L, Math.max(tr, ts));
      if (hi - lo > 0.2) res.push({ a: add(p, mul(u, lo)), b: add(p, mul(u, hi)), len: hi - lo, dir: u });
    }
  }
  return res;
}
function distLine(pt, p, u) {
  const v = sub(pt, p);
  return Math.abs(cross(u, v));
}

export function centroidOfRing(ring) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, n = ring.length; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n];
    const f = p[0] * q[1] - q[0] * p[1];
    a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f;
  }
  if (Math.abs(a) < EPS) { const b = bboxOfPoints(ring); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }
  return [cx / (3 * a), cy / (3 * a)];
}

export function multiToPath2D(mp, s = 1, ox = 0, oy = 0) {
  const path = new Path2D();
  for (const poly of mp) for (const ring of poly) ringToPath(path, ring, s, ox, oy, true);
  return path;
}
export function ringToPath(path, ring, s = 1, ox = 0, oy = 0, close = true) {
  if (!ring.length) return path;
  path.moveTo((ring[0][0] - ox) * s, (ring[0][1] - oy) * s);
  for (let i = 1; i < ring.length; i++) path.lineTo((ring[i][0] - ox) * s, (ring[i][1] - oy) * s);
  if (close) path.closePath();
  return path;
}
