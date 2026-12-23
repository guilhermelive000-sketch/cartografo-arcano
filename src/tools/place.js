// Ferramentas de colocação: objeto, espalhar, luz, texto, nota, portas e imagem de referência.
import { store, level } from "../core/store.js";
import { addEntity, addEntities, removeEntities, setLevelProp, updateEntity, pushCustom } from "../core/ops.js";
import { uid, RNG } from "../core/rng.js";
import { distPointSeg, dist } from "../core/geom.js";
import { snap, snapStep, drawBrush, setHint, clampToMap } from "./common.js";
import { opts, label as tipLabel, cross } from "./shapes.js";
import { h, section, slider, segmented, checkbox, select, button, colorInput, promptText, modal, field, toast } from "../ui/dom.js";
import { assetLibrary } from "../ui/thumbs.js";
import { ASSETS } from "../assets/index.js";
import { drawObject } from "../render/objects.js";
import { drawPortal, PORTAL_KINDS } from "../render/portals.js";
import { wallStyle } from "../render/geometry.js";
import { LAYERS, layerName } from "../core/doc.js";
import { FONTS } from "../ui/fonts.js";

const LAYER_OPTS = [{ value: "auto", label: "Automática (do objeto)" }, ...LAYERS.map((l) => ({ value: l.id, label: `${l.name} (${l.key})` }))];
const layerKey = (e) => {
  if (e.ctrlKey || e.metaKey) return null;
  const map = { "1": 100, "2": 200, "3": 300, "4": 400, "7": 700, "9": 900 };
  if (e.altKey && e.key === "1") return -200;
  if (e.altKey && e.key === "4") return -100;
  return map[e.key] ?? null;
};

// Posição encaixada de um objeto (alinha a borda à grade)
export function snapObject(p, a, rot = 0, scale = 1, force = false) {
  if (!force && (!store.view.snap || p.alt)) return [p.x, p.y];
  const st = snapStep();
  let [w, hh] = a.size.map((v) => v * scale);
  if (Math.abs(Math.sin((rot * Math.PI) / 180)) > 0.7) [w, hh] = [hh, w];
  const one = (v, s) => {
    if (s < 0.9 * st) return Math.round(v / (st / 2)) * (st / 2);
    const frac = s / st - Math.floor(s / st);
    if (frac < 0.15 || frac > 0.85) return Math.round((v - s / 2) / st) * st + s / 2;
    return Math.round(v / (st / 2)) * (st / 2);
  };
  return [one(p.x, w), one(p.y, hh)];
}

// ================= OBJETO =================
let lib = null;
let mirrorHeld = false;
export const objectTool = {
  id: "object", name: "Objetos", icon: "object", key: "O", cursor: "none",
  hint: "Clique para colocar • roda: girar (Z+roda: devagar) • Alt+roda: tamanho • Shift+roda: próximo objeto • segure A: espelhar • botão direito: girar 90°",
  activate() {
    opts("object", { asset: "mesa_redonda", rot: 0, scale: 1, color: null, layer: "auto", randRot: false, randScale: false, randFlip: false, autoLight: true });
    setHint(this.hint);
    this._kd = (e) => { if (e.key.toLowerCase() === "a" && !e.ctrlKey) mirrorHeld = true; if (e.key.toLowerCase() === "z") this.zHeld = true; };
    this._ku = (e) => { if (e.key.toLowerCase() === "a") mirrorHeld = false; if (e.key.toLowerCase() === "z") this.zHeld = false; };
    window.addEventListener("keydown", this._kd); window.addEventListener("keyup", this._ku);
  },
  deactivate() { window.removeEventListener("keydown", this._kd); window.removeEventListener("keyup", this._ku); mirrorHeld = false; },
  panel(el) {
    const o = opts("object", {});
    lib = assetLibrary({ selected: [o.asset], onChange: (ids) => { if (ids[0]) { o.asset = ids[0]; renderColor(); } } });
    const colorWrap = h("div");
    const renderColor = () => {
      colorWrap.innerHTML = "";
      const a = ASSETS[o.asset];
      if (a?.colorable) colorWrap.append(colorInput({ label: "Cor do objeto", value: o.color || a.colorable, onChange: (v) => (o.color = v) }));
    };
    renderColor();
    el.append(
      section("Biblioteca", lib),
      section("Ao colocar",
        colorWrap,
        select({ label: "Camada", options: LAYER_OPTS, value: o.layer, onChange: (v) => (o.layer = v === "auto" ? "auto" : +v) }),
        checkbox({ label: "Rotação aleatória", checked: o.randRot, onChange: (v) => (o.randRot = v) }),
        checkbox({ label: "Tamanho aleatório (±15%)", checked: o.randScale, onChange: (v) => (o.randScale = v) }),
        checkbox({ label: "Espelhar aleatoriamente", checked: o.randFlip, onChange: (v) => (o.randFlip = v) }),
        checkbox({ label: "Criar luz junto (tochas, velas, fogueiras…)", checked: o.autoLight, onChange: (v) => (o.autoLight = v) }),
      ),
    );
  },
  preview() {
    const o = store.toolOpts.object, a = ASSETS[o.asset];
    const m = store.viewport.mouse;
    if (!a || !m) return null;
    const [x, y] = clampToMap(...snapObject(m, a, o.rot, o.scale));
    return { id: "_preview", asset: o.asset, x, y, rot: o.rot, scale: o.scale, flip: mirrorHeld, color: o.color, variant: this.variant || 0, layer: o.layer === "auto" ? undefined : o.layer };
  },
  onDown(p) {
    const o = store.toolOpts.object;
    if (p.button === 2) { o.rot = (o.rot + 90) % 360; return; }
    const pr = this.preview();
    if (!pr) return;
    const a = ASSETS[o.asset];
    const ent = { id: uid("o"), asset: o.asset, x: pr.x, y: pr.y, rot: o.rot, scale: o.scale };
    if (o.randRot) ent.rot = Math.floor(Math.random() * 24) * 15;
    if (o.randScale) ent.scale = Math.round(o.scale * (0.85 + Math.random() * 0.3) * 100) / 100;
    if (mirrorHeld || (o.randFlip && Math.random() < 0.5)) ent.flip = true;
    if (a.variants > 1) ent.variant = this.variant ?? Math.floor(Math.random() * a.variants);
    if (a.colorable && o.color) ent.color = o.color;
    if (o.layer !== "auto") ent.layer = o.layer;
    this.variant = a.variants > 1 ? Math.floor(Math.random() * a.variants) : 0;
    if (a.light && o.autoLight) {
      store.history.begin("Colocar objeto");
      addEntity("objects", ent);
      addEntity("lights", { id: uid("l"), x: ent.x, y: ent.y, radius: a.light.radius, intensity: a.light.intensity, color: a.light.color, shadows: true, from: ent.id });
      store.history.commit();
    } else addEntity("objects", ent);
  },
  onMove() {},
  onWheel(p, e) {
    const o = store.toolOpts.object;
    if (e.shiftKey) { lib?.next(e.deltaY > 0 ? 1 : -1); return true; }
    if (e.altKey) { o.scale = Math.round(Math.max(0.2, Math.min(6, o.scale * (e.deltaY > 0 ? 0.95 : 1.05))) * 100) / 100; return true; }
    const step = this.zHeld ? 5 : 15;
    o.rot = (((o.rot + (e.deltaY > 0 ? step : -step)) % 360) + 360) % 360;
    return true;
  },
  onKey(e) {
    const ly = layerKey(e);
    if (ly != null) { store.toolOpts.object.layer = ly; store.emit("toast", `Camada: ${layerName(ly)}`); return true; }
    if (e.key.toLowerCase() === "r" && !e.ctrlKey) { const o = store.toolOpts.object; o.rot = (o.rot + (e.shiftKey ? 270 : 90)) % 360; return true; }
    return false;
  },
  drawOverlay(ctx, view) {
    const pr = this.preview();
    if (!pr || !view.mouse.inside) return;
    drawObject(ctx, pr, view.cam.zoom * view.dpr, { alpha: 0.75 });
    const a = ASSETS[pr.asset];
    tipLabel(ctx, view, pr.x + a.size[0] / 2 * pr.scale, pr.y + a.size[1] / 2 * pr.scale, `${a.name} • ${Math.round(pr.rot)}° • ${Math.round(pr.scale * 100)}%`);
  },
};

// ================= ESPALHAR =================
let scat = null;
export const scatterTool = {
  id: "scatter", name: "Espalhar objetos", icon: "scatter", key: "E", cursor: "none",
  hint: "Pinte para espalhar os objetos selecionados (árvores, pedras, grama…) • Alt/botão direito: remover • roda: tamanho do pincel",
  activate() { opts("scatter", { assets: ["arvore_carvalho", "arvore_betula", "arbusto"], size: 6, density: 0.5, spacing: 0.8, scaleMin: 0.8, scaleMax: 1.15, randRot: true, randFlip: true }); setHint(this.hint); },
  panel(el) {
    const o = opts("scatter", {});
    const size = slider({ label: "Tamanho do pincel", min: 1, max: 20, step: 0.5, value: o.size, format: (v) => v.toString().replace(".", ",") + " cél.", onInput: (v) => (o.size = v) });
    store.on("tool-opts", (x) => { if (x === o) size.set(o.size); });
    el.append(
      section("Objetos a espalhar (clique para marcar vários)", assetLibrary({ multi: true, selected: o.assets, onChange: (ids) => (o.assets = ids), height: "260px" })),
      section("Pincel", size,
        slider({ label: "Densidade", min: 0.05, max: 1, step: 0.05, value: o.density, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.density = v) }),
        slider({ label: "Espaço entre objetos", min: 0.3, max: 2, step: 0.05, value: o.spacing, format: (v) => v.toFixed(2).replace(".", ","), onInput: (v) => (o.spacing = v) }),
        slider({ label: "Tamanho mínimo", min: 0.3, max: 2, step: 0.05, value: o.scaleMin, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.scaleMin = v) }),
        slider({ label: "Tamanho máximo", min: 0.3, max: 2.5, step: 0.05, value: o.scaleMax, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.scaleMax = v) }),
        checkbox({ label: "Rotação aleatória", checked: o.randRot, onChange: (v) => (o.randRot = v) }),
        checkbox({ label: "Espelhar aleatoriamente", checked: o.randFlip, onChange: (v) => (o.randFlip = v) }),
      ),
    );
  },
  onDown(p) {
    const o = store.toolOpts.scatter;
    const erase = p.alt || p.button === 2;
    if (!erase && !o.assets.length) { toast("Selecione pelo menos um objeto na biblioteca.", "warn"); return; }
    scat = { erase, placed: [], removed: new Set(), last: null, rng: new RNG(Date.now() & 0xffffff) };
    this.stamp(p.x, p.y);
  },
  onMove(p, e, down) {
    if (!scat) return;
    const o = store.toolOpts.scatter;
    if (scat.last && dist(scat.last, [p.x, p.y]) < o.size * 0.25) return;
    this.stamp(p.x, p.y);
  },
  stamp(x, y) {
    const o = store.toolOpts.scatter, L = level();
    scat.last = [x, y];
    const r = o.size / 2;
    if (scat.erase) {
      const set = o.assets.length ? new Set(o.assets) : null;
      for (const ob of L.objects) if ((!set || set.has(ob.asset)) && Math.hypot(ob.x - x, ob.y - y) < r) scat.removed.add(ob.id);
      scat.placed = scat.placed.filter((ob) => Math.hypot(ob.x - x, ob.y - y) >= r);
      if (scat.removed.size) store.viewport.setExclude(scat.removed, [{ x0: x - r - 3, y0: y - r - 3, x1: x + r + 3, y1: y + r + 3 }]);
      return;
    }
    const rng = scat.rng;
    const area = Math.PI * r * r;
    const avg = o.assets.reduce((s, id) => s + Math.max(...(ASSETS[id]?.size || [1, 1])), 0) / o.assets.length;
    const tries = Math.max(1, Math.round((area / (avg * avg)) * o.density * 1.2));
    const near = L.objects.filter((ob) => Math.hypot(ob.x - x, ob.y - y) < r + avg * 2).concat(scat.placed);
    for (let i = 0; i < tries; i++) {
      const a = rng.range(0, Math.PI * 2), d = r * Math.sqrt(rng.next());
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      if (px < 0 || py < 0 || px > store.doc.width || py > store.doc.height) continue;
      const id = rng.pick(o.assets), as = ASSETS[id];
      if (!as) continue;
      const sc = Math.round(rng.range(o.scaleMin, o.scaleMax) * 100) / 100;
      const rad = (Math.max(...as.size) * sc) / 2;
      let ok = true;
      for (const ob of near) {
        const oa = ASSETS[ob.asset];
        const orad = oa ? (Math.max(...oa.size) * (ob.scale || 1)) / 2 : 0.5;
        if (Math.hypot(ob.x - px, ob.y - py) < (rad + orad) * o.spacing) { ok = false; break; }
      }
      if (!ok) continue;
      const ent = { id: uid("o"), asset: id, x: Math.round(px * 100) / 100, y: Math.round(py * 100) / 100, rot: o.randRot ? Math.round(rng.range(0, 360)) : 0, scale: sc };
      if (o.randFlip && rng.chance(0.5)) ent.flip = true;
      if (as.variants > 1) ent.variant = rng.int(0, as.variants - 1);
      scat.placed.push(ent); near.push(ent);
    }
  },
  onUp() {
    if (!scat) return;
    const s = scat; scat = null;
    if (s.erase) {
      store.viewport.setExclude(null, []);
      if (s.removed.size) removeEntities("objects", [...s.removed]);
      return;
    }
    if (s.placed.length) addEntities("objects", s.placed);
  },
  onWheel(p, e) {
    const o = store.toolOpts.scatter;
    o.size = Math.max(1, Math.min(20, o.size + (e.deltaY > 0 ? -0.5 : 0.5)));
    store.emit("tool-opts", o);
    return true;
  },
  onKey(e) { if (e.key === "[" || e.key === "]") { const o = store.toolOpts.scatter; o.size = Math.max(1, Math.min(20, o.size + (e.key === "]" ? 1 : -1))); store.emit("tool-opts", o); return true; } return false; },
  drawOverlay(ctx, view) {
    const m = view.mouse;
    if (scat?.placed?.length) { const s = view.cam.zoom * view.dpr; for (const ob of scat.placed) drawObject(ctx, ob, s, { shadowPass: true }); for (const ob of scat.placed) drawObject(ctx, ob, s); }
    if (m.inside) drawBrush(ctx, view, m.x, m.y, store.toolOpts.scatter.size / 2, "#a8e08a", m.alt);
  },
};

// ================= LUZ =================
export const LIGHT_PRESETS = {
  tocha: { name: "Tocha", color: "#ffa04a", radius: 5, intensity: 0.95 },
  vela: { name: "Vela", color: "#ffc070", radius: 2.5, intensity: 0.6 },
  fogueira: { name: "Fogueira", color: "#ff9a40", radius: 7, intensity: 1 },
  lanterna: { name: "Lanterna", color: "#ffd28a", radius: 4.5, intensity: 0.85 },
  luar: { name: "Luar", color: "#9fb8ff", radius: 9, intensity: 0.55 },
  dia: { name: "Luz do dia", color: "#fff2d6", radius: 12, intensity: 0.8 },
  magica: { name: "Mágica (roxa)", color: "#a98aff", radius: 4, intensity: 0.8 },
  veneno: { name: "Mágica (verde)", color: "#7dff9a", radius: 4, intensity: 0.75 },
  gelo: { name: "Gélida (azul)", color: "#7fd8ff", radius: 4, intensity: 0.75 },
  lava: { name: "Lava", color: "#ff5a14", radius: 5, intensity: 1 },
};
export const lightTool = {
  id: "light", name: "Luz", icon: "light", key: "L", cursor: "crosshair",
  hint: "Clique para colocar uma luz • as paredes bloqueiam a luz • ajuste a escuridão do andar logo abaixo",
  activate() {
    opts("light", { preset: "tocha", ...LIGHT_PRESETS.tocha, shadows: true });
    setHint(this.hint);
    if (!store.view.lighting || !store.view.showLights) { store.view.lighting = true; store.view.showLights = true; store.emit("view-change"); }
  },
  panel(el) {
    const o = opts("light", {});
    const L = level();
    const rad = slider({ label: "Alcance", min: 0.5, max: 20, step: 0.5, value: o.radius, format: (v) => v.toString().replace(".", ",") + " cél.", onInput: (v) => (o.radius = v) });
    const int = slider({ label: "Intensidade", min: 0.1, max: 2, step: 0.05, value: o.intensity, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.intensity = v) });
    const col = h("input", { type: "color", value: o.color });
    col.addEventListener("input", () => (o.color = col.value));
    const presets = segmented({ options: Object.entries(LIGHT_PRESETS).map(([value, p]) => ({ value, label: p.name })), value: o.preset, small: true, onChange: (v) => { Object.assign(o, LIGHT_PRESETS[v], { preset: v }); rad.set(o.radius); int.set(o.intensity); col.value = o.color; } });
    el.append(
      section("Tipo de luz", presets),
      section("Ajustes", rad, int, h("label", { class: "field color" }, h("span", { class: "flabel" }, "Cor"), col), checkbox({ label: "Paredes bloqueiam (sombras)", checked: o.shadows, onChange: (v) => (o.shadows = v) })),
      section("Iluminação do andar",
        checkbox({ label: "Usar iluminação (escuridão + luzes)", checked: L.ambient.enabled, onChange: (v) => setLevelProp(["ambient", "enabled"], v) }),
        slider({ label: "Luz ambiente", min: 0, max: 1, step: 0.02, value: L.ambient.brightness, format: (v) => Math.round(v * 100) + "%", onChange: (v) => setLevelProp(["ambient", "brightness"], v) }),
        colorInput({ label: "Cor da escuridão", value: L.ambient.color, onChange: (v) => setLevelProp(["ambient", "color"], v) }),
        h("p", { class: "hint" }, "0% = breu total (masmorra), 100% = dia claro. A cor tinge as áreas escuras (azul = noite)."),
      ),
    );
  },
  onDown(p) {
    if (p.button !== 0) return;
    const o = store.toolOpts.light;
    const [x, y] = snap(p, { step: (store.settings.snapStep || 1) / 2 });
    addEntity("lights", { id: uid("l"), x, y, radius: o.radius, intensity: o.intensity, color: o.color, shadows: o.shadows });
  },
  onMove() {},
  drawOverlay(ctx, view) {
    const m = view.mouse;
    if (!m.inside) return;
    const o = store.toolOpts.light;
    const [x, y] = snap(m, { step: (store.settings.snapStep || 1) / 2 });
    const z = view.cam.zoom;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, o.radius, 0, Math.PI * 2);
    ctx.setLineDash([6 / z, 4 / z]); ctx.lineWidth = 1.5 / z; ctx.strokeStyle = o.color; ctx.stroke();
    ctx.restore();
    lightIcon(ctx, view, x, y, o.color);
  },
};
export function lightIcon(ctx, view, x, y, color, selected = false) {
  const z = view.cam.zoom, r = 7 / z;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = (selected ? 2.5 : 1.5) / z; ctx.strokeStyle = selected ? "#fff" : "#111"; ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.moveTo(x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r * 1.4); ctx.lineTo(x + Math.cos(a) * r * 1.9, y + Math.sin(a) * r * 1.9); }
  ctx.strokeStyle = color; ctx.lineWidth = 1.5 / z; ctx.stroke();
  ctx.restore();
}

// ================= TEXTO =================
export const textTool = {
  id: "text", name: "Texto", icon: "text", key: "Y", cursor: "text",
  hint: "Clique no mapa para escrever um texto (nomes de lugares, salas, avisos) • duplo clique com a Seleção edita",
  activate() { opts("text", { font: "Cinzel", size: 0.8, color: "#f3e6c4", outline: "#1a1410", outlineWidth: 0.12, bold: false }); setHint(this.hint); },
  panel(el) {
    const o = opts("text", {});
    el.append(section("Estilo do texto",
      select({ label: "Fonte", options: FONTS.map((f) => ({ value: f.family, label: f.label })), value: o.font, onChange: (v) => (o.font = v) }),
      slider({ label: "Tamanho", min: 0.2, max: 5, step: 0.05, value: o.size, format: (v) => v.toFixed(2).replace(".", ",") + " cél.", onInput: (v) => (o.size = v) }),
      colorInput({ label: "Cor", value: o.color, onChange: (v) => (o.color = v) }),
      colorInput({ label: "Contorno", value: o.outline, onChange: (v) => (o.outline = v) }),
      slider({ label: "Espessura do contorno", min: 0, max: 0.4, step: 0.01, value: o.outlineWidth, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.outlineWidth = v) }),
      checkbox({ label: "Negrito", checked: o.bold, onChange: (v) => (o.bold = v) }),
    ));
  },
  async onDown(p) {
    if (p.button !== 0) return;
    const o = store.toolOpts.text;
    const [x, y] = snap(p, { step: 0.25 });
    const text = await promptText({ title: "Novo texto", label: "Texto (Ctrl+Enter quebra linha)", multiline: true, value: "" });
    if (!text?.trim()) return;
    addEntity("labels", { id: uid("t"), x, y, text: text.trim(), font: o.font, size: o.size, color: o.color, outline: o.outline, outlineWidth: o.outlineWidth, bold: o.bold || undefined });
  },
  onMove() {},
  drawOverlay(ctx, view) { if (view.mouse.inside) cross(ctx, view, snap(view.mouse, { step: 0.25 })); },
};

// ================= NOTA =================
export const noteTool = {
  id: "note", name: "Nota do mestre", icon: "note", key: "N", cursor: "crosshair",
  hint: "Clique para fixar uma nota (descrição da sala, armadilha, segredo). As notas não aparecem na imagem exportada.",
  activate() { setHint(this.hint); if (!store.view.showNotes) { store.view.showNotes = true; store.emit("view-change"); } },
  panel(el) { el.append(section("Notas do mestre", h("p", { class: "hint" }, "Use notas para descrições lidas em voz alta, segredos, armadilhas e encontros. Na nota, o botão ✦ IA escreve a descrição para você."))); },
  onDown(p) {
    if (p.button !== 0) return;
    const [x, y] = snap(p, { step: 0.5 });
    const n = { id: uid("n"), x, y, title: "Nova nota", text: "" };
    addEntity("notes", n);
    store.emit("edit-entity", { kind: "notes", id: n.id });
  },
  onMove() {},
  drawOverlay(ctx, view) { if (view.mouse.inside) { const [x, y] = snap(view.mouse, { step: 0.5 }); notePin(ctx, view, x, y, "#e9b949", true); } },
};
export function notePin(ctx, view, x, y, color = "#e9b949", ghost = false) {
  const z = view.cam.zoom, s = 1 / z;
  ctx.save();
  ctx.globalAlpha = ghost ? 0.6 : 1;
  ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-9 * s, -10 * s, -9 * s, -22 * s, 0, -22 * s); ctx.bezierCurveTo(9 * s, -22 * s, 9 * s, -10 * s, 0, 0);
  ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 1.5 * s; ctx.strokeStyle = "#1a1206"; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -15 * s, 3.5 * s, 0, Math.PI * 2); ctx.fillStyle = "#1a1206"; ctx.fill();
  ctx.restore();
}

// ================= PORTA / JANELA =================
export function nearestWall(x, y, maxD = 0.7) {
  const L = level();
  let best = null;
  const test = (a, b, thick, style) => {
    const r = distPointSeg([x, y], a, b);
    if (r.d < maxD && (!best || r.d < best.d)) best = { d: r.d, a, b, t: r.t, thick, style };
  };
  for (const bd of L.buildings) {
    if (!bd.wall || bd.wall === "none") continue;
    const st = wallStyle(bd.wall);
    for (const poly of bd.poly) for (const ring of poly) for (let i = 0; i < ring.length; i++) test(ring[i], ring[(i + 1) % ring.length], st.thick, bd.wall);
  }
  for (const w of L.walls) {
    const st = wallStyle(w.style), n = w.points.length, m = w.closed ? n : n - 1;
    for (let i = 0; i < m; i++) test(w.points[i], w.points[(i + 1) % n], st.thick, w.style);
  }
  return best;
}
export function portalOnWall(x, y, width, snapOn = true) {
  const wh = nearestWall(x, y);
  if (!wh) return null;
  const { a, b } = wh;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  let t = ((x - a[0]) * ux + (y - a[1]) * uy);
  if (snapOn) { const st = (store.settings.snapStep || 1) / 2; t = Math.round((t - width / 2) / st) * st + width / 2; }
  t = Math.max(width / 2, Math.min(L - width / 2, t));
  if (L < width - 0.01) return null;
  return { x: a[0] + ux * t, y: a[1] + uy * t, angle: Math.round((Math.atan2(uy, ux) * 180) / Math.PI * 100) / 100, thick: wh.thick, style: wh.style };
}
export const portalTool = {
  id: "portal", name: "Portas e janelas", icon: "door", key: "D", cursor: "none",
  hint: "Passe o mouse sobre uma parede e clique para colocar • modo Livre: em qualquer lugar (roda gira) • F inverte o lado",
  activate() { opts("portal", { kind: "porta", mode: "anchored", angle: 0, flip: false, width: null }); setHint(this.hint); },
  panel(el) {
    const o = opts("portal", {});
    const list = h("div", { class: "portalgrid" });
    const render = () => {
      list.innerHTML = "";
      for (const [id, k] of Object.entries(PORTAL_KINDS)) {
        const c = h("canvas", { width: 120, height: 60, class: "portalthumb" });
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#2a2d35"; ctx.fillRect(0, 0, 120, 60);
        ctx.setTransform(40, 0, 0, 40, 60, 30);
        ctx.fillStyle = "#6f6a63"; ctx.fillRect(-1.6, -0.14, 3.2, 0.28);
        ctx.clearRect(-(k.width / 2) * (2 / Math.max(2, k.width)), -0.2, 0, 0);
        drawPortal(ctx, { kind: id, x: 0, y: 0, angle: 0, width: Math.min(k.width, 2) * (k.width > 1 ? 0.75 : 1) }, { thick: 0.28, wallColor: "#7f786e" });
        list.appendChild(h("button", { class: "portalbtn" + (o.kind === id ? " on" : ""), title: k.name, onclick: () => { o.kind = id; o.width = null; render(); w.set(k.width); } }, c, h("span", {}, k.name)));
      }
    };
    const w = slider({ label: "Largura", min: 0.5, max: 6, step: 0.5, value: o.width || PORTAL_KINDS[o.kind].width, format: (v) => v.toString().replace(".", ",") + " cél.", onInput: (v) => (o.width = v) });
    render();
    el.append(
      section("Tipo", list),
      section("Colocação", segmented({ options: [{ value: "anchored", label: "Na parede" }, { value: "free", label: "Livre" }], value: o.mode, onChange: (v) => (o.mode = v) }), w, checkbox({ label: "Inverter lado (F)", checked: o.flip, onChange: (v) => (o.flip = v) })),
    );
  },
  current() {
    const o = store.toolOpts.portal, m = store.viewport.mouse;
    if (!m) return null;
    const width = o.width || PORTAL_KINDS[o.kind].width;
    if (o.mode === "anchored") {
      const pw = portalOnWall(m.x, m.y, width, store.view.snap && !m.alt);
      if (!pw) return { invalid: true, x: m.x, y: m.y, angle: o.angle, width, kind: o.kind };
      return { kind: o.kind, x: pw.x, y: pw.y, angle: pw.angle, width, flip: o.flip, thick: pw.thick };
    }
    const [x, y] = snap(m, { step: (store.settings.snapStep || 1) / 2 });
    return { kind: o.kind, x, y, angle: o.angle, width, flip: o.flip, free: true };
  },
  onDown(p) {
    const o = store.toolOpts.portal;
    if (p.button === 2) { o.angle = (o.angle + 90) % 360; return; }
    const c = this.current();
    if (!c || c.invalid) { toast("Coloque a porta sobre uma parede (ou use o modo Livre).", "warn", 2000); return; }
    const ent = { id: uid("p"), kind: c.kind, x: Math.round(c.x * 1000) / 1000, y: Math.round(c.y * 1000) / 1000, angle: c.angle, width: c.width };
    if (c.flip) ent.flip = true;
    if (c.free) ent.free = true;
    addEntity("portals", ent);
  },
  onMove() {},
  onWheel(p, e) { const o = store.toolOpts.portal; if (o.mode !== "free") return false; o.angle = (((o.angle + (e.deltaY > 0 ? 15 : -15)) % 360) + 360) % 360; return true; },
  onKey(e) { if (e.key.toLowerCase() === "f") { store.toolOpts.portal.flip = !store.toolOpts.portal.flip; return true; } return false; },
  drawOverlay(ctx, view) {
    const c = this.current();
    if (!c || !view.mouse.inside) return;
    ctx.save();
    ctx.globalAlpha = c.invalid ? 0.35 : 0.9;
    drawPortal(ctx, c, { thick: c.thick || 0.28, wallColor: "#8a847a" });
    ctx.restore();
    if (c.invalid) tipLabel(ctx, view, c.x, c.y, "aproxime de uma parede");
  },
};

// ================= IMAGEM DE REFERÊNCIA =================
let traceDrag = null;
export const traceTool = {
  id: "trace", name: "Imagem de referência", icon: "image", key: "I", cursor: "move",
  hint: "Carregue um mapa/rascunho para decalcar por cima • arraste para mover • ela não sai na exportação",
  activate() { setHint(this.hint); },
  panel(el) {
    const L = level();
    const file = h("input", { type: "file", accept: "image/*", style: { display: "none" } });
    file.addEventListener("change", async () => {
      const f = file.files[0];
      if (!f) return;
      const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
      const img = new Image(); img.src = url; await img.decode();
      const w = store.doc.width, hh = (img.height / img.width) * w;
      setLevelProp(["trace"], { src: url, x: 0, y: 0, w, h: hh, opacity: 0.5, visible: true });
      store.emit("trace-change"); store.emit("tool-panel");
    });
    const t = L.trace;
    el.append(section("Imagem", button(t ? "Trocar imagem" : "Carregar imagem…", () => file.click(), { icon: "image" }), file));
    if (t) el.append(section("Ajustes",
      checkbox({ label: "Mostrar", checked: t.visible, onChange: (v) => { t.visible = v; store.emit("trace-change"); } }),
      slider({ label: "Opacidade", min: 0.05, max: 1, step: 0.05, value: t.opacity, format: (v) => Math.round(v * 100) + "%", onInput: (v) => { t.opacity = v; store.emit("trace-change"); } }),
      slider({ label: "Largura (células)", min: 2, max: 200, step: 0.5, value: t.w, format: (v) => v.toString().replace(".", ","), onInput: (v) => { const k = v / t.w; t.w = v; t.h *= k; store.emit("trace-change"); } }),
      button("Remover imagem", () => { setLevelProp(["trace"], null); store.emit("trace-change"); store.emit("tool-panel"); }, { kind: "danger", small: true, icon: "trash" }),
    ));
  },
  onDown(p) { const t = level().trace; if (t) traceDrag = { sx: p.x, sy: p.y, ox: t.x, oy: t.y }; },
  onMove(p) { const t = level().trace; if (traceDrag && t) { t.x = traceDrag.ox + p.x - traceDrag.sx; t.y = traceDrag.oy + p.y - traceDrag.sy; store.emit("trace-change"); } },
  onUp() { traceDrag = null; },
};
