import { drawPortal, PORTAL_KINDS } from "../src/render/portals.js";
window.runPortals = () => {
  const kinds = Object.keys(PORTAL_KINDS);
  const S = 110, cols = 4, rows = Math.ceil(kinds.length / cols);
  const c = document.createElement("canvas"); c.width = cols * 3 * S; c.height = rows * 2 * S; document.body.append(c);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#8a6a48"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(S, S);
  kinds.forEach((k, i) => {
    const cx = (i % cols) * 3 + 1.5, cy = Math.floor(i / cols) * 2 + 1;
    const w = PORTAL_KINDS[k].width, t = 0.28;
    ctx.fillStyle = "#6f6a62"; ctx.fillRect(cx - 1.5, cy - t / 2, 3, t);
    ctx.strokeStyle = "#1b1712"; ctx.lineWidth = 0.03; ctx.strokeRect(cx - 1.5, cy - t / 2, 3, t);
    drawPortal(ctx, { kind: k, x: cx, y: cy, angle: 0, width: w }, { thick: t, wallColor: "#6f6a62" });
    ctx.fillStyle = "#fff"; ctx.font = "0.16px sans-serif"; ctx.fillText(k, cx - 1.4, cy + 0.7);
  });
};
