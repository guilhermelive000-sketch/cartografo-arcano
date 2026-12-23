// Ferramentas de forma: Construção (salas), Parede, Padrão, Telhado, Caminho.
import { store, level } from "../core/store.js";
import { addEntity } from "../core/ops.js";
import { uid } from "../core/rng.js";
import { snap, snapV, shapeToMulti, addRoom, subtractRoom, polyPreview, dashedRect, setHint } from "./common.js";
import { h, section, segmented, checkbox, slider, select, field } from "../ui/dom.js";
import { texPicker } from "../ui/thumbs.js";
import { WALL_STYLES, ROOF_STYLES } from "../texgen/index.js";
import { PATH_STYLES } from "../render/paths.js";
import { ROOF_TYPES } from "../render/roofs.js";
import { LAYERS } from "../core/doc.js";

export const opts = (id, defaults) => (store.toolOpts[id] ||= { ...defaults });

const SHAPES = [{ value: "rect", label: "Retângulo", icon: "building" }, { value: "ellipse", label: "Elipse" }, { value: "poly", label: "Polígono" }];

// Desenho de forma genérico (retângulo / elipse / polígono)
function shapeDrawer(toolId) {
  return {
    st: null,
    pts: [],
    down(p) {
      const o = store.toolOpts[toolId];
      const q = snap(p);
      if (o.shape === "poly") {
        if (this.pts.length >= 3 && Math.hypot(q[0] - this.pts[0][0], q[1] - this.pts[0][1]) < 0.2) return "close";
        this.pts.push(q);
        return null;
      }
      this.st = { a: q, b: q, erase: p.alt || p.button === 2 };
      return null;
    },
    move(p) { if (this.st) this.st.b = snap(p); this.cur = snap(p); },
    up(p) {
      if (!this.st) return null;
      const s = this.st; this.st = null;
      return { shape: shapeToMulti(store.toolOpts[toolId].shape, s.a, s.b), erase: s.erase };
    },
    finishPoly(erase = false) {
      const pts = this.pts; this.pts = [];
      return { shape: shapeToMulti("poly", null, null, pts), erase };
    },
    cancel() { this.st = null; this.pts = []; },
    overlay(ctx, view, fill = "rgba(214,168,74,0.15)") {
      const o = store.toolOpts[toolId];
      if (o.shape === "poly" && this.pts.length) polyPreview(ctx, view, this.cur ? [...this.pts, this.cur] : this.pts, this.pts.length >= 2, "#d6a84a", fill);
      if (this.st) {
        const sh = shapeToMulti(o.shape, this.st.a, this.st.b);
        if (sh) polyPreview(ctx, view, sh[0][0], true, this.st.erase ? "#ff7a6a" : "#d6a84a", this.st.erase ? "rgba(255,80,60,0.15)" : fill);
        const w = Math.abs(this.st.b[0] - this.st.a[0]), hh = Math.abs(this.st.b[1] - this.st.a[1]);
        label(ctx, view, Math.max(this.st.a[0], this.st.b[0]), Math.max(this.st.a[1], this.st.b[1]), `${fmt(w)} × ${fmt(hh)}`);
      }
      if (this.cur && !this.st && !this.pts.length) cross(ctx, view, this.cur);
    },
  };
}
const fmt = (v) => (Math.round(v * 100) / 100).toString().replace(".", ",");
export function label(ctx, view, x, y, text) {
  const z = view.cam.zoom;
  ctx.save();
  ctx.font = `${12 / z}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = "rgba(10,10,14,0.85)"; ctx.fillRect(x + 6 / z, y + 6 / z, w + 10 / z, 18 / z);
  ctx.fillStyle = "#f2e6c8"; ctx.fillText(text, x + 11 / z, y + 19 / z);
  ctx.restore();
}
export function cross(ctx, view, q) {
  const z = view.cam.zoom;
  ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 1 / z;
  ctx.beginPath(); ctx.moveTo(q[0] - 6 / z, q[1]); ctx.lineTo(q[0] + 6 / z, q[1]); ctx.moveTo(q[0], q[1] - 6 / z); ctx.lineTo(q[0], q[1] + 6 / z); ctx.stroke();
  ctx.restore();
}

// ================= CONSTRUÇÃO =================
const bDraw = shapeDrawer("building");
export const buildingTool = {
  id: "building", name: "Construção (salas)", icon: "building", key: "B", cursor: "crosshair",
  hint: "Arraste para criar uma sala • salas que se sobrepõem se unem • Alt+arrastar: apagar área • Polígono: clique os pontos, Enter fecha",
  activate() { opts("building", { shape: "rect", floor: "tabuas", wall: "pedra", merge: true }); setHint(this.hint); },
  deactivate() { bDraw.cancel(); },
  panel(el) {
    const o = opts("building", {});
    el.append(
      section("Forma", segmented({ options: SHAPES, value: o.shape, onChange: (v) => { o.shape = v; bDraw.cancel(); } })),
      section("Piso", texPicker({ kinds: ["floor", "terrain", "pattern"], value: o.floor, onPick: (v) => (o.floor = v), extra: [{ id: "none", name: "Sem piso" }] })),
      section("Parede", texPicker({ kinds: ["wall"], value: "w_" + o.wall, onPick: (v) => (o.wall = v.replace(/^w_/, "")), extra: [{ id: "none", name: "Sem parede" }] })),
      section("Opções", checkbox({ label: "Unir com salas iguais que se sobrepõem", checked: o.merge, onChange: (v) => (o.merge = v) }), h("p", { class: "hint" }, "Dica: segure Alt e arraste para recortar (apagar) parte de uma sala.")),
    );
  },
  onDown(p) { const r = bDraw.down(p); if (r === "close") this.commit(bDraw.finishPoly(p.alt)); },
  onMove(p) { bDraw.move(p); },
  onUp(p) { const r = bDraw.up(p); if (r) this.commit(r); },
  onDblClick(p) { if (store.toolOpts.building.shape === "poly") this.commit(bDraw.finishPoly(p.alt)); },
  onKey(e) {
    if (e.key === "Enter" && store.toolOpts.building.shape === "poly") { this.commit(bDraw.finishPoly(e.altKey)); return true; }
    if (e.key === "Escape") { bDraw.cancel(); return true; }
    return false;
  },
  commit(r) {
    if (!r?.shape) return;
    const o = store.toolOpts.building;
    if (r.erase) store.history.run("Apagar área", () => subtractRoom(r.shape));
    else store.history.run("Criar sala", () => addRoom(r.shape, { floor: o.floor, wall: o.wall === "none" ? "none" : o.wall, merge: o.merge }));
  },
  drawOverlay(ctx, view) { bDraw.overlay(ctx, view); },
};

// ================= PADRÃO =================
const pDraw = shapeDrawer("pattern");
export const patternTool = {
  id: "pattern", name: "Padrão (piso livre)", icon: "pattern", key: "P", cursor: "crosshair",
  hint: "Arraste para preencher uma área com textura • Polígono: clique os pontos, Enter fecha",
  activate() { opts("pattern", { shape: "rect", tex: "paralelepipedo", color: null, opacity: 1, outline: false, soft: 0, layer: 100 }); setHint(this.hint); },
  deactivate() { pDraw.cancel(); },
  panel(el) {
    const o = opts("pattern", {});
    el.append(
      section("Forma", segmented({ options: SHAPES, value: o.shape, onChange: (v) => { o.shape = v; pDraw.cancel(); } })),
      section("Textura", texPicker({ kinds: ["floor", "terrain", "pattern", "rock"], value: o.tex, onPick: (v) => (o.tex = v) })),
      section("Aparência",
        slider({ label: "Opacidade", min: 0.1, max: 1, step: 0.05, value: o.opacity, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.opacity = v) }),
        slider({ label: "Borda suave", min: 0, max: 1, step: 0.05, value: o.soft, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.soft = v) }),
        checkbox({ label: "Contorno escuro", checked: o.outline, onChange: (v) => (o.outline = v) }),
        tintRow(o),
      ),
      section("Camada", select({ options: LAYERS.map((l) => ({ value: l.id, label: l.name })), value: o.layer, onChange: (v) => (o.layer = +v) })),
    );
  },
  onDown(p) { const r = pDraw.down(p); if (r === "close") this.commit(pDraw.finishPoly()); },
  onMove(p) { pDraw.move(p); },
  onUp(p) { const r = pDraw.up(p); if (r && !r.erase) this.commit(r); },
  onDblClick() { if (store.toolOpts.pattern.shape === "poly") this.commit(pDraw.finishPoly()); },
  onKey(e) {
    if (e.key === "Enter" && store.toolOpts.pattern.shape === "poly") { this.commit(pDraw.finishPoly()); return true; }
    if (e.key === "Escape") { pDraw.cancel(); return true; }
    return false;
  },
  commit(r) {
    if (!r?.shape) return;
    const o = store.toolOpts.pattern;
    const ent = { id: uid("pt"), poly: r.shape, tex: o.tex, opacity: o.opacity, layer: o.layer };
    if (o.color) ent.color = o.color;
    if (o.outline) ent.outline = true;
    if (o.soft) ent.soft = o.soft;
    addEntity("patterns", ent);
  },
  drawOverlay(ctx, view) { pDraw.overlay(ctx, view, "rgba(120,180,255,0.15)"); },
};

function tintRow(o) {
  const inp = h("input", { type: "color", value: o.color || "#ffffff" });
  const chk = h("input", { type: "checkbox", checked: !!o.color });
  inp.addEventListener("input", () => { if (chk.checked) o.color = inp.value; });
  chk.addEventListener("change", () => { o.color = chk.checked ? inp.value : null; });
  return h("label", { class: "check" }, chk, h("span", {}, "Tingir com cor"), inp);
}

// ================= TELHADO =================
let roofDrag = null;
export const roofTool = {
  id: "roof", name: "Telhado", icon: "roof", key: "U", cursor: "crosshair",
  hint: "Arraste um retângulo sobre a construção para criar o telhado • os telhados podem ser escondidos no menu Exibir",
  activate() { opts("roof", { type: "quatro_aguas", style: "telha", dir: "auto", chimney: false }); setHint(this.hint); if (!store.view.roofs) { store.view.roofs = true; store.emit("view-change"); } },
  panel(el) {
    const o = opts("roof", {});
    el.append(
      section("Tipo", segmented({ options: Object.entries(ROOF_TYPES).map(([value, label]) => ({ value, label })), value: o.type, onChange: (v) => (o.type = v), small: true })),
      section("Material", texPicker({ kinds: ["roof"], value: "r_" + o.style, onPick: (v) => (o.style = v.replace(/^r_/, "")) })),
      section("Opções",
        select({ label: "Direção da cumeeira", options: [{ value: "auto", label: "Automática (lado maior)" }, { value: "h", label: "Horizontal" }, { value: "v", label: "Vertical" }], value: o.dir, onChange: (v) => (o.dir = v) }),
        checkbox({ label: "Chaminé", checked: o.chimney, onChange: (v) => (o.chimney = v) }),
      ),
    );
  },
  onDown(p) { const q = snap(p); roofDrag = { a: q, b: q }; },
  onMove(p) { if (roofDrag) roofDrag.b = snap(p); this.cur = snap(p); },
  onUp() {
    if (!roofDrag) return;
    const { a, b } = roofDrag; roofDrag = null;
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), hh = Math.abs(b[1] - a[1]);
    if (w < 0.8 || hh < 0.8) return;
    const o = store.toolOpts.roof;
    const r = { id: uid("r"), x, y, w, h: hh, type: o.type, style: o.style };
    if (o.dir !== "auto") r.dir = o.dir;
    if (o.chimney) r.chimney = true;
    addEntity("roofs", r);
  },
  drawOverlay(ctx, view) {
    if (roofDrag) { dashedRect(ctx, view, roofDrag.a[0], roofDrag.a[1], roofDrag.b[0], roofDrag.b[1]); label(ctx, view, Math.max(roofDrag.a[0], roofDrag.b[0]), Math.max(roofDrag.a[1], roofDrag.b[1]), `${fmt(Math.abs(roofDrag.b[0] - roofDrag.a[0]))} × ${fmt(Math.abs(roofDrag.b[1] - roofDrag.a[1]))}`); }
    else if (this.cur) cross(ctx, view, this.cur);
  },
};

// ================= PAREDE e CAMINHO (pontos) =================
function pointsTool({ id, name, icon, key, hint, defaults, panel, commit, overlayColor }) {
  let pts = [];
  let cur = null;
  const finish = (closed = false) => {
    const o = store.toolOpts[id];
    if (pts.length >= 2) commit(pts.slice(), o, closed);
    pts = [];
  };
  return {
    id, name, icon, key, cursor: "crosshair", hint,
    activate() { opts(id, defaults); setHint(hint); },
    deactivate() { pts = []; },
    panel(el) { panel(el, opts(id, defaults)); },
    onDown(p) {
      if (p.button === 2) { if (pts.length >= 2) finish(); else pts = []; return; }
      const q = snap(p);
      if (pts.length >= 3 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 0.25) { finish(true); return; }
      const last = pts[pts.length - 1];
      if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 0.05) return;
      pts.push(q);
    },
    onMove(p) { cur = snap(p); },
    onDblClick() { finish(); },
    onKey(e) {
      if (e.key === "Enter") { finish(e.shiftKey); return true; }
      if (e.key === "Escape") { pts = []; return true; }
      if (e.key === "Backspace" && pts.length) { pts.pop(); return true; }
      return false;
    },
    drawOverlay(ctx, view) {
      if (pts.length) polyPreview(ctx, view, cur ? [...pts, cur] : pts, false, overlayColor || "#d6a84a");
      else if (cur) cross(ctx, view, cur);
    },
  };
}

export const wallTool = pointsTool({
  id: "wall", name: "Parede", icon: "wall", key: "W",
  hint: "Clique para marcar pontos da parede • duplo clique ou Enter termina • clique no 1º ponto fecha • Backspace desfaz ponto",
  defaults: { style: "pedra" },
  panel(el, o) {
    el.append(section("Estilo da parede", texPicker({ kinds: ["wall"], value: "w_" + o.style, onPick: (v) => (o.style = v.replace(/^w_/, "")) })), h("p", { class: "hint" }, "Paredes livres servem para divisórias, muros e ruínas. Para salas completas use a ferramenta Construção."));
  },
  commit(points, o, closed) { addEntity("walls", { id: uid("w"), points, style: o.style, closed: !!closed }); },
});

export const pathTool = pointsTool({
  id: "path", name: "Caminho", icon: "path", key: "H",
  hint: "Clique para traçar estradas, rios, cercas e muros • duplo clique ou Enter termina • Backspace desfaz ponto",
  defaults: { style: "estrada_terra", width: null, smooth: true },
  overlayColor: "#7fc7ff",
  panel(el, o) {
    const list = h("div", { class: "stylelist" });
    const render = () => {
      list.innerHTML = "";
      for (const [id, st] of Object.entries(PATH_STYLES)) list.appendChild(h("button", { class: "stylebtn" + (o.style === id ? " on" : ""), onclick: () => { o.style = id; o.width = null; render(); w.set(st.width); } }, st.name));
    };
    const w = slider({ label: "Largura", min: 0.1, max: 8, step: 0.1, value: o.width || PATH_STYLES[o.style].width, format: (v) => v.toFixed(1).replace(".", ",") + " cél.", onInput: (v) => (o.width = v) });
    render();
    el.append(section("Estilo", list), section("Opções", w, checkbox({ label: "Curvas suaves", checked: o.smooth, onChange: (v) => (o.smooth = v) })));
  },
  commit(points, o, closed) {
    const st = PATH_STYLES[o.style];
    const e = { id: uid("pa"), points, style: o.style, width: o.width || st.width, layer: st.layer };
    if (o.smooth !== st.smooth) e.smooth = o.smooth;
    if (closed) e.closed = true;
    addEntity("paths", e);
  },
});
