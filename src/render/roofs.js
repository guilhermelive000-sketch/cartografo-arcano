// Telhados: quatro águas, duas águas, cônico e plano, com sombreamento por face e sombra no chão.
import { patternFor } from "./textures.js";
import { ROOF_STYLES } from "../texgen/index.js";
import { rgba } from "../assets/kit.js";

export const ROOF_TYPES = {
  quatro_aguas: "Quatro águas",
  duas_aguas: "Duas águas",
  conico: "Cônico (torre)",
  plano: "Plano",
};

const LIGHT = [-0.6, -0.8];

// Faces em coordenadas locais (centro 0,0). Cada face: {pts, down:[dx,dy] (direção de caimento)}
export function roofFaces(r) {
  const hw = r.w / 2, hh = r.h / 2;
  const type = r.type || "quatro_aguas";
  const horiz = r.dir ? r.dir === "h" : r.w >= r.h;
  if (type === "plano") return [{ pts: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], down: [0, 1], flat: true }];
  if (type === "duas_aguas") {
    if (horiz) return [
      { pts: [[-hw, -hh], [hw, -hh], [hw, 0], [-hw, 0]], down: [0, -1] },
      { pts: [[-hw, 0], [hw, 0], [hw, hh], [-hw, hh]], down: [0, 1] },
    ];
    return [
      { pts: [[-hw, -hh], [0, -hh], [0, hh], [-hw, hh]], down: [-1, 0] },
      { pts: [[0, -hh], [hw, -hh], [hw, hh], [0, hh]], down: [1, 0] },
    ];
  }
  if (horiz) {
    const k = Math.min(hh, hw);
    return [
      { pts: [[-hw, -hh], [hw, -hh], [hw - k, 0], [-hw + k, 0]], down: [0, -1] },
      { pts: [[-hw + k, 0], [hw - k, 0], [hw, hh], [-hw, hh]], down: [0, 1] },
      { pts: [[-hw, -hh], [-hw + k, 0], [-hw, hh]], down: [-1, 0] },
      { pts: [[hw, -hh], [hw, hh], [hw - k, 0]], down: [1, 0] },
    ];
  }
  const k = Math.min(hw, hh);
  return [
    { pts: [[-hw, -hh], [0, -hh + k], [0, hh - k], [-hw, hh]], down: [-1, 0] },
    { pts: [[0, -hh + k], [hw, -hh], [hw, hh], [0, hh - k]], down: [1, 0] },
    { pts: [[-hw, -hh], [hw, -hh], [0, -hh + k]], down: [0, -1] },
    { pts: [[-hw, hh], [0, hh - k], [hw, hh]], down: [0, 1] },
  ];
}

function polyPath(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); }

// ctx em células
export function drawRoof(ctx, r, s, opts = {}) {
  const st = ROOF_STYLES[r.style] || ROOF_STYLES.telha;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const rot = ((r.rot || 0) * Math.PI) / 180;
  const shadowK = r.height ?? 1;
  // sombra no chão
  ctx.save();
  ctx.translate(cx + 0.28 * shadowK, cy + 0.36 * shadowK);
  ctx.rotate(rot);
  ctx.fillStyle = "rgba(0,0,0,0.42)";
  ctx.filter = `blur(${Math.max(1, 0.22 * s)}px)`;
  if (r.type === "conico") { ctx.beginPath(); ctx.arc(0, 0, Math.min(r.w, r.h) / 2, 0, Math.PI * 2); ctx.fill(); }
  else { ctx.beginPath(); ctx.rect(-r.w / 2, -r.h / 2, r.w, r.h); ctx.fill(); }
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.lineJoin = "round";
  if (r.type === "conico") {
    const R = Math.min(r.w, r.h) / 2;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = patternFor(ctx, st.tex, s, opts.forExport); ctx.fill();
    // sombreamento cônico
    const g = ctx.createConicGradient(-rot + Math.atan2(LIGHT[1], LIGHT[0]), 0, 0);
    g.addColorStop(0, "rgba(255,255,255,0.18)"); g.addColorStop(0.25, "rgba(0,0,0,0.05)"); g.addColorStop(0.5, "rgba(0,0,0,0.38)"); g.addColorStop(0.75, "rgba(0,0,0,0.05)"); g.addColorStop(1, "rgba(255,255,255,0.18)");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba("#000000", 0.35); ctx.lineWidth = 0.02;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.stroke(); }
    for (let rr = R * 0.25; rr < R; rr += R * 0.18) { ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.strokeStyle = rgba("#000000", 0.18); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, R * 0.08, 0, Math.PI * 2); ctx.fillStyle = "#3a2a1c"; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.strokeStyle = "#150f0b"; ctx.lineWidth = 0.05; ctx.stroke();
    ctx.restore();
    return;
  }
  const faces = roofFaces(r);
  for (const f of faces) {
    polyPath(ctx, f.pts);
    const ang = Math.atan2(f.down[1], f.down[0]) - Math.PI / 2; // textura: caimento +y
    ctx.fillStyle = patternFor(ctx, st.tex, s, opts.forExport, (ang * 180) / Math.PI);
    ctx.fill();
    // luz: direção de caimento no mundo
    const dx = f.down[0] * Math.cos(rot) - f.down[1] * Math.sin(rot), dy = f.down[0] * Math.sin(rot) + f.down[1] * Math.cos(rot);
    const lit = f.flat ? 0 : dx * LIGHT[0] + dy * LIGHT[1]; // >0 virado para a luz
    ctx.fillStyle = lit >= 0 ? `rgba(255,240,220,${0.14 * lit})` : `rgba(10,6,4,${0.42 * -lit + 0.06})`;
    ctx.fill();
  }
  // cumeeiras e espigões
  ctx.lineCap = "round";
  const ridges = [];
  for (const f of faces) for (let i = 0; i < f.pts.length; i++) {
    const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length];
    const onEdge = (p) => Math.abs(Math.abs(p[0]) - r.w / 2) < 1e-6 || Math.abs(Math.abs(p[1]) - r.h / 2) < 1e-6;
    if (!(onEdge(a) && onEdge(b) && (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[1] - b[1]) < 1e-6))) ridges.push([a, b]);
  }
  for (const [a, b] of ridges) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = "#1a120d"; ctx.lineWidth = 0.09; ctx.stroke();
    ctx.strokeStyle = rgba("#e8d8c0", 0.35); ctx.lineWidth = 0.035; ctx.stroke();
  }
  ctx.beginPath(); ctx.rect(-r.w / 2, -r.h / 2, r.w, r.h);
  ctx.strokeStyle = "#150f0b"; ctx.lineWidth = 0.06; ctx.stroke();
  if (r.chimney) {
    const x = r.w * 0.22, y = -r.h * 0.18;
    ctx.fillStyle = "#6e6660"; ctx.strokeStyle = "#150f0b"; ctx.lineWidth = 0.03;
    ctx.beginPath(); ctx.rect(x - 0.22, y - 0.22, 0.44, 0.44); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1d1714"; ctx.beginPath(); ctx.rect(x - 0.12, y - 0.12, 0.24, 0.24); ctx.fill();
  }
  ctx.restore();
}

export function roofCorners(r) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const rot = ((r.rot || 0) * Math.PI) / 180, c = Math.cos(rot), s = Math.sin(rot);
  return [[-r.w / 2, -r.h / 2], [r.w / 2, -r.h / 2], [r.w / 2, r.h / 2], [-r.w / 2, r.h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}
