// Pincéis: terreno, caverna e água.
import { store, level } from "../core/store.js";
import { ensureMask, maskCells } from "../core/doc.js";
import { MASK_RES } from "../core/mask.js";
import { pushMaskStroke, setLevelProp, notify, pushCustom } from "../core/ops.js";
import { drawBrush, setHint } from "./common.js";
import { opts } from "./shapes.js";
import { h, section, slider, segmented, checkbox, select, button, field } from "../ui/dom.js";
import { texThumb, texPicker } from "../ui/thumbs.js";
import { TEX, ROCK_STYLES } from "../texgen/index.js";
import { WATER_STYLES } from "../render/water.js";

function brushSize(o, delta) {
  const steps = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 14];
  let i = steps.findIndex((s) => s >= o.size - 1e-6);
  if (i < 0) i = steps.length - 1;
  i = Math.max(0, Math.min(steps.length - 1, i + delta));
  o.size = steps[i];
  store.emit("tool-opts", o);
}

// Motor de pincel genérico: chama stamp(x, y, erase) ao longo do traço.
function strokeEngine({ getMasks, stamp, label, kinds, liveCommit = false }) {
  let st = null;
  return {
    down(p, o) {
      const erase = p.alt || p.button === 2;
      const masks = getMasks(erase);
      for (const m of masks) m.beginStroke();
      st = { masks, last: [p.x, p.y], erase, lastCommit: performance.now() };
      stamp(p.x, p.y, erase);
    },
    move(p, o) {
      if (!st) return;
      const [lx, ly] = st.last;
      const d = Math.hypot(p.x - lx, p.y - ly);
      const step = Math.max(0.05, o.size * 0.22);
      const n = Math.floor(d / step);
      for (let i = 1; i <= n; i++) stamp(lx + ((p.x - lx) * i) / n, ly + ((p.y - ly) * i) / n, st.erase);
      if (n) st.last = [p.x, p.y];
      if (liveCommit && performance.now() - st.lastCommit > 140) {
        for (const m of st.masks) m.cv = m.version;
        st.lastCommit = performance.now();
        notify(level().id, "all", kinds);
      }
    },
    up() {
      if (!st) return;
      const recs = st.masks.map((m) => m.endStroke());
      st = null;
      pushMaskStroke(label, recs, kinds);
    },
    active: () => !!st,
  };
}

function brushPanel(el, o, extra) {
  const size = slider({ label: "Tamanho do pincel", min: 0.25, max: 14, step: 0.25, value: o.size, format: (v) => v.toString().replace(".", ",") + " cél.", onInput: (v) => (o.size = v) });
  const hard = slider({ label: "Dureza da borda", min: 0, max: 1, step: 0.05, value: o.hardness, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.hardness = v) });
  const str = slider({ label: "Intensidade", min: 0.05, max: 1, step: 0.05, value: o.strength, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (o.strength = v) });
  store.on("tool-opts", (x) => { if (x === o) size.set(o.size); });
  el.append(section("Pincel", size, hard, str, h("p", { class: "hint" }, "Roda do mouse ou [ ] mudam o tamanho • Alt ou botão direito apaga")));
  if (extra) el.append(extra);
}

// ================= TERRENO =================
let tStroke = null;
export const terrainTool = {
  id: "terrain", name: "Terreno", icon: "terrain", key: "T", cursor: "none",
  hint: "Pinte texturas de terreno • 4 espaços de textura • Alt/botão direito: apagar (volta à textura base)",
  activate() { opts("terrain", { size: 2, hardness: 0.35, strength: 0.6, slot: 1 }); setHint(this.hint); },
  panel(el) {
    const o = opts("terrain", {});
    const L = level();
    const slots = h("div", { class: "slots" });
    const renderSlots = () => {
      slots.innerHTML = "";
      L.terrain.layers.forEach((ly, i) => {
        const b = h("button", { class: "slot" + (o.slot === i ? " on" : ""), title: TEX[ly.tex]?.name || ly.tex, onclick: () => { o.slot = i; renderSlots(); renderPicker(); } }, texThumb(ly.tex, 46), h("span", {}, i === 0 ? "Base" : `${i}`));
        slots.appendChild(b);
      });
      if (L.terrain.layers.length < 8) slots.appendChild(h("button", { class: "slot add", title: "Adicionar espaço de textura", onclick: () => {
        const nl = { tex: "cascalho", mask: null };
        pushCustom({ label: "Novo espaço de textura", undo: () => { const i = L.terrain.layers.indexOf(nl); if (i >= 0) L.terrain.layers.splice(i, 1); if (o.slot >= L.terrain.layers.length) o.slot = 0; }, redo: () => L.terrain.layers.push(nl), kinds: ["terrain"] });
        o.slot = L.terrain.layers.length - 1; renderSlots(); renderPicker();
      } }, "+"));
    };
    const pickWrap = h("div");
    const renderPicker = () => {
      pickWrap.innerHTML = "";
      pickWrap.append(h("div", { class: "ptitle" }, o.slot === 0 ? "Textura base (preenche tudo)" : `Textura do espaço ${o.slot}`), texPicker({ kinds: ["terrain", "floor", "pattern"], value: L.terrain.layers[o.slot]?.tex, size: 44, onPick: (id) => { setTerrainTex(L, o.slot, id); renderSlots(); } }));
    };
    renderSlots(); renderPicker();
    const enable = checkbox({ label: "Terreno ativo neste andar", checked: L.terrain.enabled, onChange: (v) => setLevelProp(["terrain", "enabled"], v) });
    el.append(section("Texturas", enable, slots));
    brushPanel(el, o, h("div", {}, section(null, button("Preencher andar com a textura selecionada", () => fillTerrain(L, o.slot), { small: true, icon: "fill" })), pickWrap));
  },
  stroke: null,
  onDown(p) {
    const o = store.toolOpts.terrain, L = level();
    if (!L.terrain.enabled) setLevelProp(["terrain", "enabled"], true);
    const doc = store.doc;
    tStroke = strokeEngine({
      getMasks: (erase) => {
        const list = [];
        const start = erase || o.slot === 0 ? 1 : o.slot;
        for (let j = start; j < L.terrain.layers.length; j++) { if (j === o.slot && !erase && o.slot !== 0) list.push(ensureMask(doc, L, j)); else if (L.terrain.layers[j].mask) list.push(L.terrain.layers[j].mask); }
        return list;
      },
      stamp: (x, y, erase) => {
        const r = o.size * MASK_RES;
        let rect = null;
        const kinds = [];
        for (let j = 1; j < L.terrain.layers.length; j++) {
          const m = L.terrain.layers[j].mask;
          if (!m) continue;
          let res = null;
          if (!erase && j === o.slot) res = m.paint(x * MASK_RES, y * MASK_RES, r / 2, { strength: o.strength, hardness: o.hardness, mode: "add" });
          else if (erase || o.slot === 0 || j > o.slot) res = m.paint(x * MASK_RES, y * MASK_RES, r / 2, { strength: o.strength, hardness: o.hardness, mode: "sub" });
          if (res) { rect = rect ? { x0: Math.min(rect.x0, res.x0), y0: Math.min(rect.y0, res.y0), x1: Math.max(rect.x1, res.x1), y1: Math.max(rect.y1, res.y1) } : res; kinds.push("terrain:" + j); }
        }
        if (rect) store.emit("doc-change", { levelId: L.id, rects: [maskCells(rect)], kinds: [...kinds, "terrain"], maskRect: rect });
      },
      label: "Pintar terreno", kinds: ["terrain"],
    });
    tStroke.down(p, o);
  },
  onMove(p) { this.cur = [p.x, p.y]; if (tStroke?.active()) tStroke.move(p, store.toolOpts.terrain); },
  onUp() { tStroke?.up(); tStroke = null; },
  onWheel(p, e) { brushSize(store.toolOpts.terrain, e.deltaY > 0 ? -1 : 1); return true; },
  onKey(e) { if (e.key === "[" || e.key === "]") { brushSize(store.toolOpts.terrain, e.key === "]" ? 1 : -1); return true; } return false; },
  drawOverlay(ctx, view) { const m = view.mouse; if (m.inside) drawBrush(ctx, view, m.x, m.y, store.toolOpts.terrain.size / 2, "#d6e8a0", m.alt); },
};

export function setTerrainTex(L, slot, id) {
  const layer = L.terrain.layers[slot];
  if (!layer) return;
  const before = layer.tex;
  pushCustom({ label: "Trocar textura do terreno", undo: () => (layer.tex = before), redo: () => (layer.tex = id), kinds: ["terrain"], L });
}
function fillTerrain(L, slot) {
  const doc = store.doc;
  const recs = [];
  if (slot === 0) {
    for (let j = 1; j < L.terrain.layers.length; j++) { const m = L.terrain.layers[j].mask; if (m) { m.beginStroke(); m.fill(0); recs.push(m.endStroke()); } }
  } else {
    const m = ensureMask(doc, L, slot); m.beginStroke(); m.fill(255); recs.push(m.endStroke());
    for (let j = slot + 1; j < L.terrain.layers.length; j++) { const mm = L.terrain.layers[j].mask; if (mm) { mm.beginStroke(); mm.fill(0); recs.push(mm.endStroke()); } }
  }
  if (!L.terrain.enabled) setLevelProp(["terrain", "enabled"], true);
  pushMaskStroke("Preencher terreno", recs, null);
}

// ================= CAVERNA =================
let cStroke = null;
export const caveTool = {
  id: "cave", name: "Caverna", icon: "cave", key: "C", cursor: "none",
  hint: "Cavar: pinte para escavar a caverna na rocha • Abrir: abre entradas para fora • Alt/botão direito: preencher de volta",
  activate() { opts("cave", { size: 2.5, hardness: 0.7, strength: 1, mode: "dig" }); setHint(this.hint); },
  panel(el) {
    const o = opts("cave", {});
    const L = level();
    el.append(
      section("Modo", segmented({ options: [{ value: "dig", label: "Cavar caverna" }, { value: "open", label: "Abrir entrada" }], value: o.mode, onChange: (v) => (o.mode = v) })),
      section("Rocha",
        select({ label: "Estilo da rocha", options: Object.entries(ROCK_STYLES).map(([value, r]) => ({ value, label: r.name })), value: L.cave.style, onChange: (v) => setLevelProp(["cave", "style"], v, L, ["cave"]) }),
        select({ label: "A rocha cobre…", options: [{ value: "all", label: "O andar inteiro (mapa de caverna)" }, { value: "band", label: "Só uma faixa ao redor (entrada no mapa externo)" }], value: L.cave.fill || "all", onChange: (v) => setLevelProp(["cave", "fill"], v, L, ["cave"]) }),
        slider({ label: "Largura da faixa de rocha", min: 0.5, max: 6, step: 0.5, value: L.cave.band || 2, format: (v) => v.toString().replace(".", ",") + " cél.", onChange: (v) => setLevelProp(["cave", "band"], v, L, ["cave"]) }),
      ),
      section("Chão da caverna", texPicker({ kinds: ["terrain", "floor"], value: L.cave.floor, size: 44, onPick: (v) => setLevelProp(["cave", "floor"], v, L, ["cave"]) })),
    );
    brushPanel(el, o);
  },
  onDown(p) {
    const o = store.toolOpts.cave, L = level();
    const which = o.mode === "open" ? "open" : "dug";
    const m = ensureMask(store.doc, L, which);
    cStroke = strokeEngine({
      getMasks: () => [m],
      stamp: (x, y, erase) => { m.paint(x * MASK_RES, y * MASK_RES, (o.size * MASK_RES) / 2, { strength: o.strength, hardness: o.hardness, mode: erase ? "sub" : "add" }); },
      label: o.mode === "open" ? "Abrir entrada" : "Cavar caverna", kinds: ["cave"], liveCommit: true,
    });
    cStroke.down(p, o);
    notify(L.id, "all", ["cave"]);
  },
  onMove(p) { if (cStroke?.active()) cStroke.move(p, store.toolOpts.cave); },
  onUp() { cStroke?.up(); cStroke = null; },
  onWheel(p, e) { brushSize(store.toolOpts.cave, e.deltaY > 0 ? -1 : 1); return true; },
  onKey(e) { if (e.key === "[" || e.key === "]") { brushSize(store.toolOpts.cave, e.key === "]" ? 1 : -1); return true; } return false; },
  drawOverlay(ctx, view) {
    const m = view.mouse;
    if (m.inside) drawBrush(ctx, view, m.x, m.y, store.toolOpts.cave.size / 2, store.toolOpts.cave.mode === "open" ? "#9fd7ff" : "#e8c48a", m.alt);
  },
};

// ================= ÁGUA =================
let wStroke = null;
export const waterTool = {
  id: "water", name: "Água", icon: "water", key: "Q", cursor: "none",
  hint: "Pinte lagos, mar, pântanos ou lava • Alt/botão direito: apagar • para rios use a ferramenta Caminho",
  activate() { opts("water", { size: 3, hardness: 0.75, strength: 1 }); setHint(this.hint); },
  panel(el) {
    const o = opts("water", {});
    const L = level();
    el.append(section("Tipo de água", segmented({ options: Object.entries(WATER_STYLES).map(([value, w]) => ({ value, label: w.name })), value: L.water.style, onChange: (v) => setLevelProp(["water", "style"], v, L, ["water"]), small: true })));
    brushPanel(el, o);
  },
  onDown(p) {
    const o = store.toolOpts.water, L = level();
    const m = ensureMask(store.doc, L, "water");
    wStroke = strokeEngine({
      getMasks: () => [m],
      stamp: (x, y, erase) => { m.paint(x * MASK_RES, y * MASK_RES, (o.size * MASK_RES) / 2, { strength: o.strength, hardness: o.hardness, mode: erase ? "sub" : "add" }); },
      label: "Pintar água", kinds: ["water"], liveCommit: true,
    });
    wStroke.down(p, o);
  },
  onMove(p) { if (wStroke?.active()) wStroke.move(p, store.toolOpts.water); },
  onUp() { wStroke?.up(); wStroke = null; },
  onWheel(p, e) { brushSize(store.toolOpts.water, e.deltaY > 0 ? -1 : 1); return true; },
  onKey(e) { if (e.key === "[" || e.key === "]") { brushSize(store.toolOpts.water, e.key === "]" ? 1 : -1); return true; } return false; },
  drawOverlay(ctx, view) { const m = view.mouse; if (m.inside) drawBrush(ctx, view, m.x, m.y, store.toolOpts.water.size / 2, "#7fd0ff", m.alt); },
};
