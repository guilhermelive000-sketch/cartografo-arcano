// Água pintada (lagos, mar, pântano, lava) a partir dos contornos da máscara.
import { patternFor } from "./textures.js";
import { rgba } from "../assets/kit.js";

export const WATER_STYLES = {
  lago: { name: "Lago / rio", deep: "#1d4f63", shallow: "#3f8b95", bank: "#3b3427", foam: "#d9f2f2" },
  mar: { name: "Mar", deep: "#123a63", shallow: "#2f86a8", bank: "#4a4232", foam: "#ffffff" },
  pantano: { name: "Pântano", deep: "#26301f", shallow: "#4a5a33", bank: "#2c2a1c", foam: "#a7b98a", causticsAlpha: 0.08 },
  lava: { name: "Lava", deep: "#ff7b14", shallow: "#b52a0a", bank: "#1a0d08", foam: "#ffd36a", glow: "#ff6a00", causticsAlpha: 0.35 },
  gelo: { name: "Lago congelado", deep: "#7fb2cc", shallow: "#c3e3f0", bank: "#6a7f8a", foam: "#ffffff", causticsAlpha: 0.0, caustics: false },
  sangue: { name: "Sangue / poção", deep: "#3a0608", shallow: "#7a1416", bank: "#1a0606", foam: "#c03030", causticsAlpha: 0.08 },
};

// ctx em células; geo = {path, rings}; region em células
export function drawWaterArea(ctx, geo, style, s, region, opts = {}) {
  const ws = WATER_STYLES[style] || WATER_STYLES.lago;
  const blur = (c) => `blur(${Math.max(0.8, c * s)}px)`;
  const strokeRings = () => { ctx.beginPath(); for (const r of geo.rings) { r.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); } };
  ctx.save();
  ctx.lineJoin = "round";
  // margem molhada (fora)
  ctx.save();
  ctx.beginPath(); ctx.rect(region.x0 - 2, region.y0 - 2, region.x1 - region.x0 + 4, region.y1 - region.y0 + 4);
  for (const r of geo.rings) { r.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); }
  ctx.clip("evenodd");
  strokeRings(); ctx.lineWidth = 0.7; ctx.strokeStyle = rgba(ws.glow ? "#000000" : "#000000", ws.glow ? 0.55 : 0.22); ctx.filter = blur(0.22); ctx.stroke(); ctx.filter = "none";
  strokeRings(); ctx.lineWidth = 0.14; ctx.strokeStyle = ws.bank; ctx.stroke();
  ctx.restore();
  // corpo d'água
  ctx.save();
  ctx.clip(geo.path, "evenodd");
  ctx.fillStyle = ws.deep; ctx.fill(geo.path, "evenodd");
  strokeRings(); ctx.lineWidth = 2.2; ctx.strokeStyle = ws.shallow; ctx.filter = blur(0.55); ctx.globalAlpha = 0.95; ctx.stroke();
  strokeRings(); ctx.lineWidth = 0.7; ctx.strokeStyle = ws.shallow; ctx.filter = blur(0.15); ctx.globalAlpha = 0.9; ctx.stroke();
  ctx.filter = "none"; ctx.globalAlpha = 1;
  if (ws.caustics !== false) { ctx.globalAlpha = ws.causticsAlpha ?? 0.18; ctx.fillStyle = patternFor(ctx, "_caustics", s, opts.forExport); ctx.fill(geo.path, "evenodd"); ctx.globalAlpha = 1; }
  // espuma da margem
  strokeRings(); ctx.lineWidth = 0.09; ctx.strokeStyle = rgba(ws.foam, 0.55); ctx.filter = blur(0.03); ctx.stroke(); ctx.filter = "none";
  ctx.restore();
  if (ws.glow) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    strokeRings(); ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(ws.glow, 0.28); ctx.filter = blur(0.5); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
