// Caminhos: estradas, rios, cercas, muros, trilhos, pontes, penhascos.
import { catmullRom, samplePolyline } from "../core/geom.js";
import { patternFor } from "./textures.js";
import { WATER_STYLES } from "./water.js";
import { sh, rgba } from "../assets/kit.js";

export const PATH_STYLES = {
  estrada_terra: { name: "Estrada de terra", mode: "ribbon", tex: "terra_estrada", width: 2, soft: 0.45, edge: "#3e3022", layer: -100, smooth: true },
  estrada_pedra: { name: "Estrada de pedra", mode: "ribbon", tex: "paralelepipedo", width: 2, soft: 0.05, curb: "#4a453f", layer: -100, smooth: true },
  trilha: { name: "Trilha", mode: "ribbon", tex: "terra", width: 1, soft: 0.6, edge: "#3e3022", layer: -100, smooth: true },
  caminho_cascalho: { name: "Caminho de cascalho", mode: "ribbon", tex: "cascalho", width: 1.4, soft: 0.35, layer: -100, smooth: true },
  areia: { name: "Faixa de areia", mode: "ribbon", tex: "areia", width: 2, soft: 0.6, layer: -100, smooth: true },
  rio: { name: "Rio", mode: "water", water: "lago", width: 3, layer: -150, smooth: true },
  riacho: { name: "Riacho", mode: "water", water: "lago", width: 1.2, layer: -150, smooth: true },
  rio_lava: { name: "Rio de lava", mode: "water", water: "lava", width: 2, layer: -150, smooth: true },
  esgoto: { name: "Canal de esgoto", mode: "water", water: "pantano", width: 1.5, layer: -150, smooth: false },
  cerca_madeira: { name: "Cerca de madeira", mode: "fence", width: 0.25, layer: 200, smooth: false },
  muro_pedra: { name: "Muro baixo de pedra", mode: "stonewall", tex: "paralelepipedo", width: 0.5, layer: 200, smooth: false },
  cerca_viva: { name: "Cerca viva", mode: "hedge", width: 0.9, layer: 200, smooth: true },
  trilhos: { name: "Trilhos de mina", mode: "rails", width: 1, layer: 100, smooth: true },
  ponte: { name: "Ponte de madeira", mode: "bridge", width: 2, layer: 400, smooth: false },
  penhasco: { name: "Penhasco / desnível", mode: "cliff", tex: "rocha", width: 0.8, layer: -100, smooth: true },
  corda: { name: "Corda", mode: "rope", width: 0.08, layer: 400, smooth: true },
};

export function pathPoints(p) {
  const st = PATH_STYLES[p.style] || PATH_STYLES.estrada_terra;
  const smooth = p.smooth ?? st.smooth;
  if (smooth && p.points.length >= 3) return catmullRom(p.points, !!p.closed, 0.15);
  return p.points;
}

function strokePath(ctx, pts, closed) {
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  if (closed) ctx.closePath();
}

// ctx em unidades de célula; s = px por célula
export function drawPath(ctx, p, s, opts = {}) {
  const st = PATH_STYLES[p.style] || PATH_STYLES.estrada_terra;
  const pts = pathPoints(p);
  if (pts.length < 2) return;
  const w = p.width || st.width;
  ctx.save();
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  switch (st.mode) {
    case "ribbon": {
      const pat = patternFor(ctx, p.tex || st.tex, s, opts.forExport);
      if (st.edge) { strokePath(ctx, pts, p.closed); ctx.filter = `blur(${Math.max(1, w * 0.25 * s)}px)`; ctx.strokeStyle = rgba(st.edge, 0.35); ctx.lineWidth = w * 1.15; ctx.stroke(); ctx.filter = "none"; }
      if (st.curb) { strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#1c1916"; ctx.lineWidth = w + 0.22; ctx.stroke(); strokePath(ctx, pts, p.closed); ctx.strokeStyle = st.curb; ctx.lineWidth = w + 0.14; ctx.stroke(); }
      const soft = st.soft || 0;
      if (soft > 0.01) {
        strokePath(ctx, pts, p.closed);
        ctx.filter = `blur(${Math.max(0.8, soft * w * s * 0.22)}px)`;
        ctx.strokeStyle = pat; ctx.lineWidth = w; ctx.globalAlpha = 0.85; ctx.stroke();
        ctx.filter = "none"; ctx.globalAlpha = 1;
      }
      strokePath(ctx, pts, p.closed);
      ctx.strokeStyle = pat; ctx.lineWidth = w * (1 - soft * 0.55); ctx.stroke();
      break;
    }
    case "water": drawWaterStroke(ctx, pts, w, WATER_STYLES[p.water || st.water] || WATER_STYLES.lago, s, opts); break;
    case "fence": {
      const samples = samplePolyline(pts, 1, !!p.closed);
      strokePath(ctx, pts, p.closed);
      ctx.strokeStyle = rgba("#000000", 0.35); ctx.lineWidth = 0.1; ctx.filter = `blur(${Math.max(0.6, 0.05 * s)}px)`;
      ctx.translate(0.05, 0.07); ctx.stroke(); ctx.translate(-0.05, -0.07); ctx.filter = "none";
      for (const off of [-0.05, 0.05]) { ctx.save(); strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#2a1a0e"; ctx.lineWidth = 0.075; ctx.stroke(); ctx.strokeStyle = "#8a6240"; ctx.lineWidth = 0.045; ctx.stroke(); ctx.restore(); }
      for (const q of samples) {
        ctx.save(); ctx.translate(q.p[0], q.p[1]); ctx.rotate(q.ang);
        ctx.fillStyle = "#6e4a2c"; ctx.strokeStyle = "#1e130a"; ctx.lineWidth = 0.025;
        ctx.beginPath(); ctx.rect(-0.08, -0.08, 0.16, 0.16); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case "stonewall": {
      strokePath(ctx, pts, p.closed);
      ctx.translate(0.07, 0.09); ctx.strokeStyle = rgba("#000", 0.35); ctx.lineWidth = w; ctx.filter = `blur(${Math.max(0.8, 0.07 * s)}px)`; ctx.stroke(); ctx.filter = "none"; ctx.translate(-0.07, -0.09);
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#191613"; ctx.lineWidth = w + 0.07; ctx.stroke();
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = patternFor(ctx, st.tex, s, opts.forExport); ctx.lineWidth = w; ctx.stroke();
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = rgba("#ffffff", 0.12); ctx.lineWidth = w * 0.35; ctx.stroke();
      break;
    }
    case "hedge": {
      const samples = samplePolyline(pts, 0.32, !!p.closed);
      strokePath(ctx, pts, p.closed); ctx.translate(0.12, 0.15); ctx.strokeStyle = rgba("#000", 0.35); ctx.lineWidth = w; ctx.filter = `blur(${Math.max(0.8, 0.12 * s)}px)`; ctx.stroke(); ctx.filter = "none"; ctx.translate(-0.12, -0.15);
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#13210d"; ctx.lineWidth = w + 0.06; ctx.stroke();
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#35542a"; ctx.lineWidth = w; ctx.stroke();
      let i = 0;
      for (const q of samples) {
        const j = Math.sin(i * 12.9898) * 43758.5453; const rj = j - Math.floor(j); i++;
        const r = w * (0.32 + rj * 0.12);
        const ox = Math.cos(i * 2.1) * w * 0.12, oy = Math.sin(i * 1.7) * w * 0.12;
        const g = ctx.createRadialGradient(q.p[0] + ox - r * 0.4, q.p[1] + oy - r * 0.4, r * 0.05, q.p[0] + ox, q.p[1] + oy, r);
        g.addColorStop(0, "#82ac4e"); g.addColorStop(0.6, "#4d7a30"); g.addColorStop(1, "#2a4a1a");
        ctx.beginPath(); ctx.arc(q.p[0] + ox, q.p[1] + oy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
      }
      break;
    }
    case "rails": {
      const samples = samplePolyline(pts, 0.32, !!p.closed);
      for (const q of samples) {
        ctx.save(); ctx.translate(q.p[0], q.p[1]); ctx.rotate(q.ang);
        ctx.fillStyle = "#6a4a2e"; ctx.strokeStyle = "#24170d"; ctx.lineWidth = 0.02;
        ctx.beginPath(); ctx.rect(-0.07, -w * 0.45, 0.14, w * 0.9); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      for (const side of [-1, 1]) {
        const off = side * w * 0.28;
        const shifted = pts.map((q, k) => {
          const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
          const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
          return [q[0] - (dy / l) * off, q[1] + (dx / l) * off];
        });
        strokePath(ctx, shifted, p.closed); ctx.strokeStyle = "#1c1e21"; ctx.lineWidth = 0.08; ctx.stroke();
        strokePath(ctx, shifted, p.closed); ctx.strokeStyle = "#9aa0a8"; ctx.lineWidth = 0.04; ctx.stroke();
      }
      break;
    }
    case "bridge": {
      strokePath(ctx, pts, false); ctx.translate(0.2, 0.25); ctx.strokeStyle = rgba("#000", 0.45); ctx.lineWidth = w; ctx.lineCap = "butt"; ctx.filter = `blur(${Math.max(1, 0.15 * s)}px)`; ctx.stroke(); ctx.filter = "none"; ctx.translate(-0.2, -0.25);
      const samples = samplePolyline(pts, 0.22, false);
      for (const q of samples) {
        const j = Math.sin(q.s * 91.7) * 43758.5; const rj = j - Math.floor(j);
        ctx.save(); ctx.translate(q.p[0], q.p[1]); ctx.rotate(q.ang);
        const g = ctx.createLinearGradient(-0.1, 0, 0.1, 0); const base = rj < 0.33 ? "#8a6240" : rj < 0.66 ? "#7a5536" : "#946a45";
        g.addColorStop(0, sh(base, 1.12)); g.addColorStop(1, sh(base, 0.8));
        ctx.fillStyle = g; ctx.strokeStyle = "#24170d"; ctx.lineWidth = 0.02;
        ctx.beginPath(); ctx.rect(-0.1, -w / 2 + rj * 0.05, 0.2, w - rj * 0.08); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      for (const side of [-1, 1]) {
        const off = side * (w / 2 - 0.06);
        const shifted = pts.map((q, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [q[0] - (dy / l) * off, q[1] + (dx / l) * off]; });
        strokePath(ctx, shifted, false); ctx.strokeStyle = "#3a2614"; ctx.lineWidth = 0.1; ctx.lineCap = "round"; ctx.stroke();
        strokePath(ctx, shifted, false); ctx.strokeStyle = "#6e4a2c"; ctx.lineWidth = 0.06; ctx.stroke();
      }
      break;
    }
    case "cliff": {
      // sombra para baixo/direita, faixa de rocha e borda
      strokePath(ctx, pts, p.closed); ctx.translate(0.25, 0.3); ctx.strokeStyle = rgba("#000", 0.45); ctx.lineWidth = w * 1.2; ctx.filter = `blur(${Math.max(1, 0.25 * s)}px)`; ctx.stroke(); ctx.filter = "none"; ctx.translate(-0.25, -0.3);
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#16130f"; ctx.lineWidth = w + 0.08; ctx.stroke();
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = patternFor(ctx, p.tex || st.tex, s, opts.forExport); ctx.lineWidth = w; ctx.stroke();
      strokePath(ctx, pts, p.closed); ctx.translate(-0.05, -0.06); ctx.strokeStyle = rgba("#ffffff", 0.18); ctx.lineWidth = w * 0.3; ctx.stroke();
      break;
    }
    case "rope": {
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#3a2a14"; ctx.lineWidth = w + 0.03; ctx.stroke();
      strokePath(ctx, pts, p.closed); ctx.strokeStyle = "#b8955a"; ctx.lineWidth = w; ctx.setLineDash([0.06, 0.04]); ctx.stroke(); ctx.setLineDash([]);
      break;
    }
  }
  ctx.restore();
}

export function offsetPolyline(pts, off) {
  return pts.map((q, k) => {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [q[0] - (dy / l) * off, q[1] + (dx / l) * off];
  });
}

export function drawWaterStroke(ctx, pts, w, ws, s, opts = {}) {
  const sp = (lw, style, blur = 0, alpha = 1, P = pts) => {
    strokePath(ctx, P, false);
    ctx.lineWidth = lw; ctx.strokeStyle = style; ctx.globalAlpha = alpha;
    if (blur) ctx.filter = `blur(${Math.max(0.8, blur * s)}px)`;
    ctx.stroke(); ctx.filter = "none"; ctx.globalAlpha = 1;
  };
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  sp(w + 0.9, rgba("#000000", 0.22), 0.25);
  sp(w + 0.12, ws.bank);
  sp(w, ws.shallow);
  sp(w * 0.62, ws.deep, w * 0.16);
  if (ws.caustics !== false) sp(w * 0.9, patternFor(ctx, "_caustics", s, opts.forExport), 0, ws.causticsAlpha ?? 0.18);
  for (const side of [-1, 1]) sp(0.045, ws.foam, 0.02, 0.45, offsetPolyline(pts, side * (w / 2 - 0.05)));
  if (ws.glow) { ctx.save(); ctx.globalCompositeOperation = "lighter"; sp(w * 1.3, rgba(ws.glow, 0.25), w * 0.3); ctx.restore(); }
}
