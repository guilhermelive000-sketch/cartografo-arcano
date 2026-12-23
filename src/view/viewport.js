// Área de desenho: câmera, cache em blocos por nível de zoom, laço de redesenho e eventos.
import { store, level } from "../core/store.js";
import { renderRegion, drawGrid, drawLabel } from "../render/renderer.js";
import { onTexturesChanged } from "../render/textures.js";
import { bumpVersions, markTerrainDirty } from "../render/geometry.js";
import { boxesOverlap, growBox } from "../core/geom.js";

const CHUNK_PX = 512;
const LODS = [6, 12, 24, 48, 96, 192, 256];
const MAX_CHUNKS = 150;

export class Viewport {
  constructor(canvas) {
    this.loop = this.loop.bind(this);
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.cam = { cx: 15, cy: 10, zoom: 40 };
    this.dpr = window.devicePixelRatio || 1;
    this.chunks = new Map();
    this.queue = [];
    this.dirty = true;
    this.exclude = null;
    this.overlays = new Set(); // funções (ctx, view) desenhadas por cima
    this.live = null; // função que desenha entidades "vivas" (arrastando)
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, inside: false };
    this.tool = null;
    this.spaceDown = false;
    this.panning = null;
    this._raf = 0;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.bindEvents();
    onTexturesChanged(() => this.invalidateAll(true));
    store.on("doc-change", (e) => this.onDocChange(e));
    store.on("view-change", () => { this.invalidateAll(); });
    store.on("level-change", () => { this.invalidateAll(); });
    this.request();
  }

  // ---- coordenadas ----
  get scale() { return this.cam.zoom; }
  toWorld(sx, sy) { const { cx, cy, zoom } = this.cam; return [cx + (sx - this.w / 2) / zoom, cy + (sy - this.h / 2) / zoom]; }
  toScreen(wx, wy) { const { cx, cy, zoom } = this.cam; return [(wx - cx) * zoom + this.w / 2, (wy - cy) * zoom + this.h / 2]; }
  viewRect() { const [x0, y0] = this.toWorld(0, 0), [x1, y1] = this.toWorld(this.w, this.h); return { x0, y0, x1, y1 }; }
  // transforma contexto para unidades de célula (em pixels do dispositivo)
  applyWorld(ctx) { const { cx, cy, zoom } = this.cam; const z = zoom * this.dpr; ctx.setTransform(z, 0, 0, z, (this.w / 2 - cx * zoom) * this.dpr, (this.h / 2 - cy * zoom) * this.dpr); }

  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.w = Math.max(10, r.width); this.h = Math.max(10, r.height);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + "px"; this.canvas.style.height = this.h + "px";
    this.request();
  }

  fit() {
    const d = store.doc;
    if (!d) return;
    const z = Math.min((this.w - 60) / d.width, (this.h - 60) / d.height);
    this.cam = { cx: d.width / 2, cy: d.height / 2, zoom: Math.max(4, Math.min(220, z)) };
    store.emit("zoom", this.cam.zoom);
    this.request();
  }
  zoomAt(sx, sy, factor) {
    const [wx, wy] = this.toWorld(sx, sy);
    const z = Math.max(3, Math.min(400, this.cam.zoom * factor));
    this.cam.zoom = z;
    this.cam.cx = wx - (sx - this.w / 2) / z;
    this.cam.cy = wy - (sy - this.h / 2) / z;
    store.emit("zoom", z);
    this.request();
  }
  setZoom(z) { this.zoomAt(this.w / 2, this.h / 2, z / this.cam.zoom); }

  // ---- cache ----
  lod() {
    const want = this.cam.zoom * this.dpr;
    for (const l of LODS) if (l >= want * 0.95) return l;
    return LODS[LODS.length - 1];
  }
  chunkCells(lod) { return CHUNK_PX / lod; }
  flagsKey() { const v = store.view; return `${v.lighting ? 1 : 0}${v.roofs ? 1 : 0}${[...v.hiddenLayers].join(",")}`; }

  invalidateAll(keepVisible = false) {
    if (keepVisible) { for (const c of this.chunks.values()) c.stale = true; }
    else this.chunks.clear();
    this.request();
  }
  invalidateRect(r) {
    if (!r) return;
    const g = growBox(r, 1.2);
    for (const [k, c] of this.chunks) if (boxesOverlap(c.rect, g)) c.stale = true;
    this.request();
  }
  onDocChange(e) {
    const L = store.doc?.levels.find((l) => l.id === e.levelId) || level();
    if (L) bumpVersions(L, e.kinds);
    if (e.kinds && e.kinds.some((k) => typeof k === "string" && k.startsWith("terrain:"))) {
      for (const k of e.kinds) if (typeof k === "string" && k.startsWith("terrain:")) {
        const idx = +k.split(":")[1];
        if (e.maskRect) markTerrainDirty(L, idx, e.maskRect);
      }
    }
    if (e.rects === "all" || !e.rects) { this.invalidateAll(true); return; }
    // luzes dependem de paredes: invalida a área iluminada também
    const kinds = e.kinds || [];
    const rects = [].concat(e.rects).filter(Boolean);
    if (kinds.some((k) => ["buildings", "walls", "portals", "cave"].includes(k)) && store.view.lighting) {
      for (const lt of L.lights) {
        const lr = { x0: lt.x - lt.radius, y0: lt.y - lt.radius, x1: lt.x + lt.radius, y1: lt.y + lt.radius };
        if (rects.some((r) => boxesOverlap(r, lr))) rects.push(lr);
      }
    }
    if (kinds.includes("cave") || kinds.includes("water")) { this.invalidateAll(true); return; }
    for (const r of rects) this.invalidateRect(r);
  }

  // Entidades sendo arrastadas: saem do cache e são desenhadas "ao vivo"
  setExclude(ids, rects = []) {
    this.exclude = ids && ids.size ? ids : null;
    for (const r of rects) this.invalidateRect(r);
  }

  request() {
    this.dirty = true;
    if (!this._raf) this._raf = requestAnimationFrame(this.loop);
  }

  loop() {
    this._raf = 0;
    if (!store.doc) return;
    const t0 = performance.now();
    const more = this.draw(t0);
    if (more || this.dirty) { this.dirty = false; if (more) this._raf = requestAnimationFrame(this.loop); }
  }

  draw(t0) {
    const ctx = this.ctx, doc = store.doc, L = level();
    const dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0c0d10";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const lod = this.lod();
    const cc = this.chunkCells(lod);
    const vr = this.viewRect();
    const ix0 = Math.max(0, Math.floor(vr.x0 / cc)), iy0 = Math.max(0, Math.floor(vr.y0 / cc));
    const ix1 = Math.min(Math.ceil(doc.width / cc) - 1, Math.floor(vr.x1 / cc)), iy1 = Math.min(Math.ceil(doc.height / cc) - 1, Math.floor(vr.y1 / cc));
    const fk = this.flagsKey();
    const exKey = "";
    // sombra do papel
    this.applyWorld(ctx);
    ctx.fillStyle = "rgba(0,0,0,0.5)"; ctx.fillRect(0.15, 0.2, doc.width, doc.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const needed = [];
    let pending = false;
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const key = `${L.id}|${lod}|${ix}|${iy}|${fk}|${exKey}`;
      const ch = this.chunks.get(key);
      const rect = { x0: ix * cc, y0: iy * cc, x1: Math.min(doc.width, (ix + 1) * cc), y1: Math.min(doc.height, (iy + 1) * cc) };
      if (ch && ch.canvas) {
        this.blit(ch, rect);
        ch.used = t0;
        if (ch.stale) { needed.push({ key, ix, iy, rect, d: Math.hypot((ix + 0.5) * cc - this.cam.cx, (iy + 0.5) * cc - this.cam.cy) }); }
      } else {
        // fallback: qualquer bloco cobrindo a área (outro zoom)
        this.drawFallback(L, rect, fk, exKey);
        needed.push({ key, ix, iy, rect, d: Math.hypot((ix + 0.5) * cc - this.cam.cx, (iy + 0.5) * cc - this.cam.cy) });
      }
    }
    // renderiza blocos com orçamento de tempo
    needed.sort((a, b) => a.d - b.d);
    for (const n of needed) {
      if (performance.now() - t0 > 14) { pending = true; break; }
      const ch = this.renderChunk(n, lod, L);
      this.blit(ch, n.rect);
    }
    if (needed.length && performance.now() - t0 > 14) pending = true;
    this.evict();
    // grade, sobreposições e ferramentas
    if (store.view.grid && doc.grid.show !== false) {
      ctx.save();
      const region = vr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = (this.w / 2 - this.cam.cx * this.cam.zoom), sy = (this.h / 2 - this.cam.cy * this.cam.zoom);
      ctx.translate(sx + region.x0 * this.cam.zoom, sy + region.y0 * this.cam.zoom);
      drawGrid(ctx, doc, region, this.cam.zoom, doc.grid);
      ctx.restore();
    }
    // borda do mapa
    this.applyWorld(ctx);
    ctx.strokeStyle = "rgba(214,168,74,0.35)"; ctx.lineWidth = 1.5 / this.cam.zoom; ctx.strokeRect(0, 0, doc.width, doc.height);
    if (this.live) { this.applyWorld(ctx); try { this.live(ctx, this); } catch (e) { console.error(e); } }
    for (const fn of this.overlays) { ctx.save(); this.applyWorld(ctx); try { fn(ctx, this); } catch (e) { console.error(e); } ctx.restore(); }
    if (this.tool?.drawOverlay) { ctx.save(); this.applyWorld(ctx); try { this.tool.drawOverlay(ctx, this); } catch (e) { console.error(e); } ctx.restore(); }
    return pending;
  }

  blit(ch, rect) {
    const [sx, sy] = this.toScreen(rect.x0, rect.y0);
    const [ex, ey] = this.toScreen(rect.x1, rect.y1);
    const d = this.dpr;
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "medium";
    const px0 = Math.floor(sx * d), py0 = Math.floor(sy * d), px1 = Math.ceil(ex * d), py1 = Math.ceil(ey * d);
    ctx.drawImage(ch.canvas, 0, 0, ch.pw, ch.ph, px0, py0, px1 - px0, py1 - py0);
  }

  drawFallback(L, rect, fk, exKey) {
    let best = null;
    for (const c of this.chunks.values()) {
      if (c.levelId !== L.id || c.fk !== fk || c.exKey !== exKey || !c.canvas) continue;
      if (!boxesOverlap(c.rect, rect)) continue;
      if (!best || c.lod > best.lod) best = c;
    }
    if (!best) return;
    for (const c of this.chunks.values()) {
      if (c.levelId !== L.id || c.fk !== fk || c.exKey !== exKey || c.lod !== best.lod || !boxesOverlap(c.rect, rect)) continue;
      this.blit(c, c.rect);
    }
  }

  renderChunk(n, lod, L) {
    const doc = store.doc;
    const margin = Math.max(1, Math.ceil(64 / lod)); // células de margem para desfoques nas bordas
    const r = n.rect;
    const pw = Math.ceil((r.x1 - r.x0) * lod), ph = Math.ceil((r.y1 - r.y0) * lod);
    const big = { x0: r.x0 - margin, y0: r.y0 - margin, x1: r.x1 + margin, y1: r.y1 + margin };
    const bw = Math.ceil((big.x1 - big.x0) * lod), bh = Math.ceil((big.y1 - big.y0) * lod);
    if (!this._work || this._work.width < bw || this._work.height < bh) this._work = new OffscreenCanvas(Math.max(bw, this._work?.width || 0), Math.max(bh, this._work?.height || 0));
    const wctx = this._work.getContext("2d");
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.clearRect(0, 0, bw, bh);
    try {
      renderRegion(wctx, big, lod, {
        doc, level: L, lighting: store.view.lighting, roofs: store.view.roofs, grid: false, editor: true,
        hiddenLayers: store.view.hiddenLayers, exclude: this.exclude,
      });
    } catch (e) { console.error("[render]", e); }
    let old = this.chunks.get(n.key);
    const canvas = old?.canvas && old.canvas.width === pw && old.canvas.height === ph ? old.canvas : new OffscreenCanvas(pw, ph);
    const c = canvas.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, pw, ph);
    c.drawImage(this._work, Math.round(margin * lod), Math.round(margin * lod), pw, ph, 0, 0, pw, ph);
    const ch = { canvas, pw, ph, rect: r, lod, levelId: L.id, fk: this.flagsKey(), exKey: "", used: performance.now(), stale: false };
    this.chunks.set(n.key, ch);
    return ch;
  }

  evict() {
    if (this.chunks.size <= MAX_CHUNKS) return;
    const arr = [...this.chunks.entries()].sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < arr.length - MAX_CHUNKS; i++) this.chunks.delete(arr[i][0]);
  }

  // ---- eventos ----
  bindEvents() {
    const cv = this.canvas;
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener("pointerdown", (e) => this.onDown(e));
    window.addEventListener("pointermove", (e) => this.onMove(e));
    window.addEventListener("pointerup", (e) => this.onUp(e));
    cv.addEventListener("pointerleave", () => { this.mouse.inside = false; this.request(); });
    cv.addEventListener("pointerenter", () => { this.mouse.inside = true; });
    cv.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    cv.addEventListener("dblclick", (e) => { const p = this.evPoint(e); this.tool?.onDblClick?.(p, e); });
    window.addEventListener("keydown", (e) => { if (e.code === "Space" && !isTyping(e)) { this.spaceDown = true; cv.style.cursor = "grab"; } });
    window.addEventListener("keyup", (e) => { if (e.code === "Space") { this.spaceDown = false; this.updateCursor(); } });
  }
  evPoint(e) {
    const r = this.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const [wx, wy] = this.toWorld(sx, sy);
    return { sx, sy, x: wx, y: wy, button: e.button, shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey };
  }
  onDown(e) {
    this.canvas.focus?.();
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur && document.activeElement.tagName !== "CANVAS") document.activeElement.blur();
    const p = this.evPoint(e);
    if (e.button === 1 || (e.button === 0 && this.spaceDown)) {
      this.panning = { sx: p.sx, sy: p.sy, cx: this.cam.cx, cy: this.cam.cy };
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = "grabbing";
      e.preventDefault();
      return;
    }
    this.canvas.setPointerCapture(e.pointerId);
    this.pointerDown = true;
    this.tool?.onDown?.(p, e);
    this.request();
  }
  onMove(e) {
    const r = this.canvas.getBoundingClientRect();
    const p = this.evPoint(e);
    this.mouse = { ...p, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom };
    if (this.panning) {
      this.cam.cx = this.panning.cx - (p.sx - this.panning.sx) / this.cam.zoom;
      this.cam.cy = this.panning.cy - (p.sy - this.panning.sy) / this.cam.zoom;
      this.request();
      return;
    }
    if (this.mouse.inside || this.pointerDown) {
      this.tool?.onMove?.(p, e, this.pointerDown);
      store.emit("cursor", p);
      this.request();
    }
  }
  onUp(e) {
    if (this.panning) { this.panning = null; this.updateCursor(); return; }
    if (!this.pointerDown) return;
    this.pointerDown = false;
    const p = this.evPoint(e);
    this.tool?.onUp?.(p, e);
    this.request();
  }
  onWheel(e) {
    e.preventDefault();
    const p = this.evPoint(e);
    if (!e.ctrlKey && this.tool?.onWheel?.(p, e)) { this.request(); return; }
    const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
    this.zoomAt(p.sx, p.sy, factor);
  }
  setTool(t) {
    this.tool?.deactivate?.();
    this.tool = t;
    t?.activate?.(this);
    this.updateCursor();
    this.request();
  }
  updateCursor() { this.canvas.style.cursor = this.spaceDown ? "grab" : this.tool?.cursor || "crosshair"; }

  // Desenho rápido de entidades "vivas" fora do cache
  drawLiveLabels(ctx, labels) {
    ctx.save();
    const s = this.cam.zoom * this.dpr;
    const [ox, oy] = this.toWorld(0, 0);
    for (const lb of labels) drawLabel(ctx, lb, s, ox, oy);
    ctx.restore();
  }
}

export function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
}
