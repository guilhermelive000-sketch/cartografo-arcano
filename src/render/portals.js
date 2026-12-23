// Portas, janelas e passagens (desenhadas no sistema da parede: x ao longo, y através).
export const PORTAL_KINDS = {
  porta: { name: "Porta de madeira", width: 1, blocksLight: true, door: true },
  porta_dupla: { name: "Porta dupla", width: 2, blocksLight: true, door: true },
  porta_ferro: { name: "Porta de ferro", width: 1, blocksLight: true, door: true },
  porta_secreta: { name: "Porta secreta", width: 1, blocksLight: true, door: true, secret: true },
  grade: { name: "Grade levadiça", width: 1, blocksLight: false, door: true },
  portao: { name: "Portão de madeira", width: 2, blocksLight: false, door: true },
  cortina: { name: "Cortina", width: 1, blocksLight: true, door: true },
  janela: { name: "Janela", width: 1, blocksLight: false, window: true },
  janela_larga: { name: "Janela larga", width: 2, blocksLight: false, window: true },
  arco: { name: "Arco / passagem", width: 1, blocksLight: false, open: true },
  arco_largo: { name: "Arco largo", width: 2, blocksLight: false, open: true },
  vazio: { name: "Abertura (sem moldura)", width: 1, blocksLight: false, open: true, invisible: true },
};

const OUT = "#1a120c";

function rect(ctx, x, y, w, h, fill, stroke, lw) {
  ctx.beginPath(); ctx.rect(x, y, w, h);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
}

function woodSlab(ctx, x, y, w, h, base = "#7b5333", dark = "#4c321e", planks = 4) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(base, 1.15)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, 0.8));
  rect(ctx, x, y, w, h, g);
  ctx.strokeStyle = dark; ctx.lineWidth = Math.min(w, h) * 0.08;
  for (let i = 1; i < planks; i++) { const px = x + (w * i) / planks; ctx.beginPath(); ctx.moveTo(px, y + h * 0.1); ctx.lineTo(px, y + h * 0.9); ctx.stroke(); }
  rect(ctx, x, y, w, h, null, OUT, Math.max(0.018, h * 0.12));
}

function doorLeaf(ctx, x, y, w, h, base = "#7a4f2e", handleAt = 0.84) {
  // sombra
  ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(x + 0.025, y + 0.035, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(base, 1.28)); g.addColorStop(0.45, base); g.addColorStop(1, shade(base, 0.72));
  rect(ctx, x, y, w, h, g);
  // tábuas no comprimento
  ctx.strokeStyle = shade(base, 0.55); ctx.lineWidth = Math.max(0.01, h * 0.07);
  const n = h > 0.2 ? 3 : 2;
  for (let i = 1; i < n; i++) { const py = y + (h * i) / n; ctx.beginPath(); ctx.moveTo(x + 0.02, py); ctx.lineTo(x + w - 0.02, py); ctx.stroke(); }
  // faixas de ferro
  for (const f of handleAt > 0.5 ? [0.12, 0.6] : [0.4, 0.88]) {
    const bx = x + w * f - 0.025;
    rect(ctx, bx, y - 0.008, 0.05, h + 0.016, "#34373c", "#121315", 0.012);
    ctx.fillStyle = "#9aa0a8";
    for (const k of [0.3, 0.7]) { ctx.beginPath(); ctx.arc(bx + 0.025, y + h * k, Math.min(0.016, h * 0.09), 0, Math.PI * 2); ctx.fill(); }
  }
  rect(ctx, x, y, w, h, null, OUT, Math.max(0.022, h * 0.14));
  // maçaneta (aparece dos dois lados)
  const hx = x + w * handleAt;
  rect(ctx, hx - 0.022, y - 0.05, 0.044, h + 0.1, "#c9a24a", "#4a3410", 0.012);
}

export function shade(hexc, k) {
  const n = parseInt(hexc.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * k), g = Math.min(255, ((n >> 8) & 255) * k), b = Math.min(255, (n & 255) * k);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function jambs(ctx, w, t, color, size = 0.14) {
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2) - (sx > 0 ? size * 0.5 : size * 0.5);
    const g = ctx.createLinearGradient(x, -t * 0.62, x + size, t * 0.62);
    g.addColorStop(0, shade(color, 1.18)); g.addColorStop(1, shade(color, 0.78));
    rect(ctx, x, -t * 0.62, size, t * 1.24, g, OUT, 0.025);
  }
}

// ctx em unidades de célula. opts: { thick, wallColor, wallPattern(ctx, len)->pattern, editor }
export function drawPortal(ctx, p, opts = {}) {
  const kind = PORTAL_KINDS[p.kind] || PORTAL_KINDS.porta;
  const w = p.width || kind.width;
  const t = Math.max(0.16, opts.thick || 0.28);
  const wallC = opts.wallColor || "#7f786e";
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(((p.angle || 0) * Math.PI) / 180);
  if (p.flip) ctx.scale(1, -1);
  ctx.lineJoin = "round";
  switch (p.kind) {
    case "vazio":
      break;
    case "arco":
    case "arco_largo": {
      rect(ctx, -w / 2, -t * 0.5, w, t, "rgba(30,24,18,0.18)");
      jambs(ctx, w, t, wallC, 0.2);
      break;
    }
    case "janela":
    case "janela_larga": {
      // parapeito (parede mais fina) + vidro
      if (opts.wallPattern) { ctx.fillStyle = opts.wallPattern; ctx.beginPath(); ctx.rect(-w / 2, -t * 0.32, w, t * 0.64); ctx.fill(); }
      else rect(ctx, -w / 2, -t * 0.32, w, t * 0.64, wallC);
      rect(ctx, -w / 2, -t * 0.32, w, t * 0.64, null, OUT, 0.02);
      const g = ctx.createLinearGradient(-w / 2, -0.04, w / 2, 0.04);
      g.addColorStop(0, "rgba(190,225,245,0.95)"); g.addColorStop(0.5, "rgba(140,190,225,0.9)"); g.addColorStop(1, "rgba(200,232,250,0.95)");
      rect(ctx, -w / 2 + 0.04, -0.045, w - 0.08, 0.09, g, "#2b3a44", 0.015);
      ctx.strokeStyle = "#5a3d24"; ctx.lineWidth = 0.035;
      const n = Math.max(1, Math.round(w * 2));
      for (let i = 1; i < n; i++) { const x = -w / 2 + (w * i) / n; ctx.beginPath(); ctx.moveTo(x, -0.06); ctx.lineTo(x, 0.06); ctx.stroke(); }
      jambs(ctx, w, t, wallC, 0.1);
      break;
    }
    case "porta_secreta": {
      if (opts.wallPattern) { ctx.fillStyle = opts.wallPattern; ctx.beginPath(); ctx.rect(-w / 2 - 0.02, -t / 2, w + 0.04, t); ctx.fill(); }
      else rect(ctx, -w / 2, -t / 2, w, t, wallC);
      ctx.strokeStyle = OUT; ctx.lineWidth = 0.035;
      ctx.beginPath(); ctx.moveTo(-w / 2 - 0.02, -t / 2); ctx.lineTo(w / 2 + 0.02, -t / 2); ctx.moveTo(-w / 2 - 0.02, t / 2); ctx.lineTo(w / 2 + 0.02, t / 2); ctx.stroke();
      if (opts.editor) {
        ctx.setLineDash([0.08, 0.06]); ctx.strokeStyle = "#c58cff"; ctx.lineWidth = 0.04;
        ctx.strokeRect(-w / 2, -t / 2 - 0.05, w, t + 0.1); ctx.setLineDash([]);
      }
      break;
    }
    case "grade": {
      rect(ctx, -w / 2, -t * 0.45, w, t * 0.9, "rgba(25,20,16,0.35)");
      const n = Math.max(3, Math.round(w * 6));
      for (let i = 0; i <= n; i++) {
        const x = -w / 2 + 0.06 + ((w - 0.12) * i) / n;
        ctx.beginPath(); ctx.arc(x, 0, 0.035, 0, Math.PI * 2);
        ctx.fillStyle = "#5b5f66"; ctx.fill(); ctx.lineWidth = 0.012; ctx.strokeStyle = "#16181b"; ctx.stroke();
      }
      ctx.strokeStyle = "#2a2d31"; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.stroke();
      jambs(ctx, w, t, wallC, 0.12);
      break;
    }
    case "cortina": {
      rect(ctx, -w / 2, -t * 0.4, w, t * 0.8, "rgba(30,24,18,0.25)");
      ctx.beginPath();
      const n = Math.max(4, Math.round(w * 8));
      ctx.moveTo(-w / 2 + 0.04, -0.06);
      for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.04 + ((w - 0.08) * i) / n; ctx.lineTo(x, (i % 2 ? 0.07 : -0.06)); }
      for (let i = n; i >= 0; i--) { const x = -w / 2 + 0.04 + ((w - 0.08) * i) / n; ctx.lineTo(x, (i % 2 ? 0.12 : 0.0)); }
      ctx.closePath();
      ctx.fillStyle = p.color || "#8c2b2b"; ctx.fill(); ctx.lineWidth = 0.018; ctx.strokeStyle = "#2b0d0d"; ctx.stroke();
      jambs(ctx, w, t, wallC, 0.1);
      break;
    }
    case "portao": {
      rect(ctx, -w / 2, -t * 0.4, w, t * 0.8, "rgba(30,24,18,0.2)");
      const lw = (w - 0.2) / 2;
      woodSlab(ctx, -w / 2 + 0.1, -0.08, lw - 0.02, 0.16, "#80593a", "#4a321f", Math.max(3, Math.round(lw * 5)));
      woodSlab(ctx, 0.02, -0.08, lw - 0.02, 0.16, "#80593a", "#4a321f", Math.max(3, Math.round(lw * 5)));
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * (w / 2 - 0.05), 0, 0.11, 0, Math.PI * 2); ctx.fillStyle = "#6b4a2e"; ctx.fill(); ctx.lineWidth = 0.025; ctx.strokeStyle = OUT; ctx.stroke(); }
      break;
    }
    default: {
      // portas comuns
      rect(ctx, -w / 2, -t / 2, w, t, "rgba(16,12,9,0.82)");
      const leafT = Math.max(0.15, Math.min(0.26, t * 0.8));
      if (p.kind === "porta_dupla") {
        const lw = w / 2 - 0.08;
        doorLeaf(ctx, -w / 2 + 0.08, -leafT / 2, lw, leafT, p.color || "#6f4627", 0.86);
        doorLeaf(ctx, 0.0, -leafT / 2, lw, leafT, p.color || "#6f4627", 0.14);
      } else if (p.kind === "porta_ferro") {
        ctx.fillStyle = "rgba(0,0,0,0.35)"; ctx.fillRect(-w / 2 + 0.1, -leafT / 2 + 0.035, w - 0.14, leafT);
        const g = ctx.createLinearGradient(0, -leafT / 2, 0, leafT / 2);
        g.addColorStop(0, "#a3a9b1"); g.addColorStop(0.5, "#666b73"); g.addColorStop(1, "#3a3e43");
        rect(ctx, -w / 2 + 0.07, -leafT / 2, w - 0.14, leafT, g, "#0e1012", 0.03);
        ctx.fillStyle = "#d4d9de";
        const nr = Math.max(2, Math.round(w * 6));
        for (let i = 0; i < nr; i++) for (const k of [-0.28, 0.28]) { ctx.beginPath(); ctx.arc(-w / 2 + 0.15 + i * ((w - 0.3) / Math.max(1, nr - 1)), k * leafT, 0.018, 0, Math.PI * 2); ctx.fill(); }
        rect(ctx, w / 2 - 0.22, -leafT / 2 - 0.05, 0.045, leafT + 0.1, "#2b2e33", "#0b0c0d", 0.012);
      } else {
        doorLeaf(ctx, -w / 2 + 0.07, -leafT / 2, w - 0.14, leafT, p.color || "#7a4f2e", 0.84);
      }
      jambs(ctx, w, t, wallC, 0.13);
    }
  }
  ctx.restore();
}
