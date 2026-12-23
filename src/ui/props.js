// Painel de propriedades da seleção + camadas e andares.
import { h, section, slider, select, checkbox, colorInput, button, field, icon, segmented, toast, promptText, confirmDialog } from "./dom.js";
import { store, level } from "../core/store.js";
import { updateEntity, removeEntities, replaceCollection, pushCustom, addEntity } from "../core/ops.js";
import { selected, deleteSelection, duplicateSelection, rotateSelection, setSelection, KIND_NAMES } from "../tools/select.js";
import { ASSETS } from "../assets/index.js";
import { assetThumb, texPicker } from "./thumbs.js";
import { PORTAL_KINDS } from "../render/portals.js";
import { PATH_STYLES } from "../render/paths.js";
import { ROOF_TYPES } from "../render/roofs.js";
import { WALL_STYLES, ROOF_STYLES, TEX } from "../texgen/index.js";
import { LAYERS, layerName, createLevel } from "../core/doc.js";
import { FONTS } from "./fonts.js";
import { uid } from "../core/rng.js";
import { bboxOfMulti } from "../core/geom.js";

const LAYER_OPTS = LAYERS.map((l) => ({ value: l.id, label: l.name }));
const up = (kind, ent, patch) => { updateEntity(kind, ent, patch); };

export function renderProps(el) {
  el.innerHTML = "";
  const sel = selected();
  if (!sel.length) {
    el.append(h("div", { class: "empty" }, icon("select", 28), h("p", {}, "Nada selecionado."), h("p", { class: "hint" }, "Use a ferramenta Seleção (X) e clique em algo no mapa para editar aqui.")));
    return;
  }
  const actions = h("div", { class: "row wrap" },
    button("Duplicar", duplicateSelection, { small: true, icon: "copy" }),
    button("Girar 90°", () => rotateSelection(90), { small: true, icon: "rotate" }),
    button("Apagar", deleteSelection, { small: true, kind: "danger", icon: "trash" }),
  );
  if (sel.length > 1) {
    const counts = {};
    for (const s of sel) counts[s.kind] = (counts[s.kind] || 0) + 1;
    el.append(section(`${sel.length} itens selecionados`, h("p", { class: "hint" }, Object.entries(counts).map(([k, v]) => `${KIND_NAMES[k] || k}: ${v}`).join(" · ")), actions));
    const objs = sel.filter((s) => s.kind === "objects");
    if (objs.length) el.append(section("Objetos selecionados", select({ label: "Mover para a camada", options: LAYER_OPTS, value: objs[0].ent.layer ?? ASSETS[objs[0].ent.asset]?.layer ?? 200, onChange: (v) => { store.history.begin("Camada"); for (const o of objs) up("objects", o.ent, { layer: +v }); store.history.commit(); } })));
    return;
  }
  const { kind, ent: e } = sel[0];
  const title = { objects: ASSETS[e.asset]?.name || e.asset, lights: "Luz", labels: "Texto", notes: "Nota do mestre", portals: PORTAL_KINDS[e.kind]?.name || "Porta", paths: PATH_STYLES[e.style]?.name || "Caminho", walls: "Parede", buildings: "Sala / construção", patterns: "Padrão", roofs: "Telhado" }[kind] || kind;
  const body = [];
  if (kind === "objects") {
    const a = ASSETS[e.asset];
    body.push(h("div", { class: "objhead" }, assetThumb(e.asset, 64, e.color), h("div", {}, h("b", {}, a?.name || e.asset), h("div", { class: "hint" }, `${a?.size?.join(" × ")} células`))));
    body.push(slider({ label: "Tamanho", min: 0.1, max: 5, step: 0.05, value: e.scale || 1, format: (v) => Math.round(v * 100) + "%", onChange: (v) => up(kind, e, { scale: v }) }));
    body.push(slider({ label: "Rotação", min: 0, max: 359, step: 1, value: Math.round(e.rot || 0), format: (v) => v + "°", onChange: (v) => up(kind, e, { rot: v }) }));
    body.push(select({ label: "Camada", options: LAYER_OPTS, value: e.layer ?? a?.layer ?? 200, onChange: (v) => up(kind, e, { layer: +v }) }));
    if (a?.colorable) body.push(colorInput({ label: "Cor", value: e.color || a.colorable, onChange: (v) => up(kind, e, { color: v }) }));
    body.push(h("div", { class: "row wrap" },
      checkbox({ label: "Espelhado", checked: !!e.flip, onChange: (v) => up(kind, e, { flip: v || undefined }) }),
      checkbox({ label: "Sombra", checked: e.shadow !== false, onChange: (v) => up(kind, e, { shadow: v ? undefined : false }) }),
    ));
    if (a?.variants > 1) body.push(button("Outra variação", () => up(kind, e, { variant: ((e.variant || 0) + 1) % a.variants }), { small: true, icon: "dice" }));
    if (a?.light) body.push(button("Adicionar luz neste objeto", () => addEntity("lights", { id: uid("l"), x: e.x, y: e.y, radius: a.light.radius, intensity: a.light.intensity, color: a.light.color, shadows: true }), { small: true, icon: "light" }));
  } else if (kind === "lights") {
    body.push(slider({ label: "Alcance", min: 0.5, max: 25, step: 0.5, value: e.radius || 4, format: (v) => v.toString().replace(".", ",") + " cél.", onChange: (v) => up(kind, e, { radius: v }) }));
    body.push(slider({ label: "Intensidade", min: 0.1, max: 2, step: 0.05, value: e.intensity ?? 1, format: (v) => Math.round(v * 100) + "%", onChange: (v) => up(kind, e, { intensity: v }) }));
    body.push(colorInput({ label: "Cor", value: e.color || "#ffb060", onChange: (v) => up(kind, e, { color: v }) }));
    body.push(checkbox({ label: "Paredes bloqueiam (sombras)", checked: e.shadows !== false, onChange: (v) => up(kind, e, { shadows: v }) }));
    body.push(checkbox({ label: "Apagada", checked: !!e.off, onChange: (v) => up(kind, e, { off: v || undefined }) }));
  } else if (kind === "labels") {
    const ta = h("textarea", { rows: 3 }, e.text || "");
    ta.addEventListener("change", () => up(kind, e, { text: ta.value }));
    body.push(field("Texto", ta));
    body.push(select({ label: "Fonte", options: FONTS.map((f) => ({ value: f.family, label: f.label })), value: e.font || "Cinzel", onChange: (v) => up(kind, e, { font: v }) }));
    body.push(slider({ label: "Tamanho", min: 0.2, max: 6, step: 0.05, value: e.size || 0.8, format: (v) => v.toFixed(2).replace(".", ","), onChange: (v) => up(kind, e, { size: v }) }));
    body.push(slider({ label: "Rotação", min: -180, max: 180, step: 1, value: Math.round(e.rot || 0), format: (v) => v + "°", onChange: (v) => up(kind, e, { rot: v }) }));
    body.push(colorInput({ label: "Cor", value: e.color || "#f3e6c4", onChange: (v) => up(kind, e, { color: v }) }));
    body.push(colorInput({ label: "Contorno", value: e.outline || "#1a1410", onChange: (v) => up(kind, e, { outline: v }) }));
    body.push(checkbox({ label: "Negrito", checked: !!e.bold, onChange: (v) => up(kind, e, { bold: v || undefined }) }));
  } else if (kind === "notes") {
    body.push(noteEditor(e));
  } else if (kind === "portals") {
    body.push(select({ label: "Tipo", options: Object.entries(PORTAL_KINDS).map(([value, k]) => ({ value, label: k.name })), value: e.kind, onChange: (v) => up(kind, e, { kind: v }) }));
    body.push(slider({ label: "Largura", min: 0.5, max: 8, step: 0.5, value: e.width || 1, format: (v) => v.toString().replace(".", ",") + " cél.", onChange: (v) => up(kind, e, { width: v }) }));
    body.push(checkbox({ label: "Inverter lado", checked: !!e.flip, onChange: (v) => up(kind, e, { flip: v || undefined }) }));
    if (e.free) body.push(slider({ label: "Rotação", min: 0, max: 359, step: 5, value: Math.round(e.angle || 0), format: (v) => v + "°", onChange: (v) => up(kind, e, { angle: v }) }));
  } else if (kind === "paths") {
    body.push(select({ label: "Estilo", options: Object.entries(PATH_STYLES).map(([value, s]) => ({ value, label: s.name })), value: e.style, onChange: (v) => up(kind, e, { style: v, layer: PATH_STYLES[v].layer }) }));
    body.push(slider({ label: "Largura", min: 0.1, max: 10, step: 0.1, value: e.width || 1, format: (v) => v.toFixed(1).replace(".", ","), onChange: (v) => up(kind, e, { width: v }) }));
    body.push(checkbox({ label: "Curvas suaves", checked: e.smooth ?? PATH_STYLES[e.style]?.smooth, onChange: (v) => up(kind, e, { smooth: v }) }));
    body.push(select({ label: "Camada", options: [{ value: -150, label: "Nível da água" }, ...LAYER_OPTS], value: e.layer ?? PATH_STYLES[e.style]?.layer, onChange: (v) => up(kind, e, { layer: +v }) }));
    body.push(h("p", { class: "hint" }, "Arraste os pontos brancos para ajustar • duplo clique no caminho adiciona ponto."));
  } else if (kind === "walls") {
    body.push(texPicker({ kinds: ["wall"], value: "w_" + (e.style || "pedra"), size: 40, onPick: (v) => up(kind, e, { style: v.replace(/^w_/, "") }) }));
    body.push(checkbox({ label: "Fechada (laço)", checked: !!e.closed, onChange: (v) => up(kind, e, { closed: v }) }));
  } else if (kind === "buildings") {
    const room = level().rooms.find((r) => r.bid === e.id);
    const name = h("input", { type: "text", value: room?.name || "", placeholder: "ex.: Salão principal" });
    name.addEventListener("change", () => nameRoom(e, name.value));
    body.push(field("Nome da sala (ajuda a IA)", name));
    body.push(h("div", { class: "ptitle" }, "Piso"), texPicker({ kinds: ["floor", "terrain", "pattern"], value: e.floor, size: 40, extra: [{ id: "none", name: "Sem piso" }], onPick: (v) => replaceBuilding(e, { floor: v }) }));
    body.push(h("div", { class: "ptitle" }, "Parede"), texPicker({ kinds: ["wall"], value: "w_" + e.wall, size: 40, extra: [{ id: "none", name: "Sem parede" }], onPick: (v) => replaceBuilding(e, { wall: v === "none" ? "none" : v.replace(/^w_/, "") }) }));
    body.push(checkbox({ label: "Sombra interna nas paredes", checked: e.shadow !== false, onChange: (v) => replaceBuilding(e, { shadow: v ? undefined : false }) }));
  } else if (kind === "patterns") {
    body.push(texPicker({ kinds: ["floor", "terrain", "pattern", "rock"], value: e.tex, size: 40, onPick: (v) => up(kind, e, { tex: v }) }));
    body.push(slider({ label: "Opacidade", min: 0.05, max: 1, step: 0.05, value: e.opacity ?? 1, format: (v) => Math.round(v * 100) + "%", onChange: (v) => up(kind, e, { opacity: v }) }));
    body.push(slider({ label: "Borda suave", min: 0, max: 1, step: 0.05, value: e.soft || 0, format: (v) => Math.round(v * 100) + "%", onChange: (v) => up(kind, e, { soft: v || undefined }) }));
    body.push(checkbox({ label: "Contorno escuro", checked: !!e.outline, onChange: (v) => up(kind, e, { outline: v || undefined }) }));
    body.push(select({ label: "Camada", options: LAYER_OPTS, value: e.layer ?? 100, onChange: (v) => up(kind, e, { layer: +v }) }));
  } else if (kind === "roofs") {
    body.push(select({ label: "Tipo", options: Object.entries(ROOF_TYPES).map(([value, label]) => ({ value, label })), value: e.type, onChange: (v) => up(kind, e, { type: v }) }));
    body.push(select({ label: "Material", options: Object.entries(ROOF_STYLES).map(([value, r]) => ({ value, label: r.name })), value: e.style, onChange: (v) => up(kind, e, { style: v }) }));
    body.push(select({ label: "Cumeeira", options: [{ value: "", label: "Automática" }, { value: "h", label: "Horizontal" }, { value: "v", label: "Vertical" }], value: e.dir || "", onChange: (v) => up(kind, e, { dir: v || undefined }) }));
    body.push(checkbox({ label: "Chaminé", checked: !!e.chimney, onChange: (v) => up(kind, e, { chimney: v || undefined }) }));
    body.push(checkbox({ label: "Esconder este telhado", checked: !!e.hidden, onChange: (v) => up(kind, e, { hidden: v || undefined }) }));
  }
  el.append(section(title, ...body, actions));
}

function replaceBuilding(b, patch) {
  const L = level();
  const nb = { ...b, ...patch };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete nb[k];
  replaceCollection("buildings", L.buildings.map((x) => (x === b ? nb : x)), [bboxOfMulti(b.poly)]);
  store.selection = [{ kind: "buildings", id: nb.id }];
  store.emit("selection", store.selection);
}
function nameRoom(b, name) {
  const L = level();
  const bb = bboxOfMulti(b.poly);
  const id = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || b.id;
  const rooms = L.rooms.filter((r) => r.bid !== b.id);
  if (name.trim()) rooms.push({ id, name: name.trim(), bid: b.id, rect: [bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0] });
  replaceCollection("rooms", rooms, []);
}

export function noteEditor(n) {
  const t = h("input", { type: "text", value: n.title || "" });
  const ta = h("textarea", { rows: 10, placeholder: "Texto para ler aos jogadores, segredos, armadilhas, encontros…" }, n.text || "");
  t.addEventListener("change", () => updateEntity("notes", n, { title: t.value }));
  ta.addEventListener("change", () => updateEntity("notes", n, { text: ta.value }));
  const ai = button("✦ Escrever com IA", async () => {
    store.emit("ai-ask", { prompt: `Escreva a nota do mestre "${t.value}" localizada em (${n.x}, ${n.y}): uma descrição curta para ler em voz alta aos jogadores (2–4 frases) e, separado, detalhes só para o mestre (segredos, armadilhas, tesouro ou encontro), coerentes com o que existe nessa parte do mapa. Use a operação note com x=${n.x} y=${n.y} e depois remova a nota antiga de id ${n.id}.`, auto: true });
  }, { small: true, kind: "ai" });
  return h("div", { class: "form" }, field("Título", t), field("Texto", ta), ai, button("Copiar texto", () => { navigator.clipboard.writeText(`${t.value}\n\n${ta.value}`); toast("Copiado.", "ok", 1200); }, { small: true, icon: "copy" }));
}

// ---- Camadas e andares ----
export function renderLayers(el) {
  el.innerHTML = "";
  const v = store.view;
  const toggle = (label, key, ic) => h("button", { class: "lrow" + (v[key] ? "" : " off"), onclick: () => { v[key] = !v[key]; store.emit("view-change"); renderLayers(el); } }, icon(v[key] ? "eye" : "eyeoff", 16), h("span", {}, label));
  const layerRow = (l) => {
    const hidden = v.hiddenLayers.has(l.id);
    return h("button", { class: "lrow" + (hidden ? " off" : ""), onclick: () => { hidden ? v.hiddenLayers.delete(l.id) : v.hiddenLayers.add(l.id); store.emit("view-change"); renderLayers(el); } }, icon(hidden ? "eyeoff" : "eye", 16), h("span", {}, l.name), h("kbd", {}, l.key));
  };
  el.append(section("Exibir", toggle("Grade", "grid"), toggle("Iluminação", "lighting"), toggle("Telhados", "roofs"), toggle("Ícones das luzes", "showLights"), toggle("Notas do mestre", "showNotes")));
  el.append(section("Camadas de objetos", ...LAYERS.map(layerRow)));
  const f = v.selectFilter;
  const filt = Object.entries(KIND_NAMES).map(([k, name]) => h("label", { class: "check" }, (() => { const i = h("input", { type: "checkbox", checked: !f || f.has(k) }); i.addEventListener("change", () => { const s = v.selectFilter || new Set(Object.keys(KIND_NAMES)); i.checked ? s.add(k) : s.delete(k); v.selectFilter = s.size === Object.keys(KIND_NAMES).length ? null : s; }); return i; })(), h("span", {}, name)));
  el.append(section("A seleção pega…", h("div", { class: "grid2" }, filt)));
  // andares
  const doc = store.doc;
  const lv = h("div", { class: "levels" });
  doc.levels.forEach((L, i) => lv.append(h("div", { class: "lvl" + (i === store.levelIndex ? " on" : "") },
    h("button", { class: "lname", onclick: () => switchLevel(i) }, `${i + 1}. ${L.name}`),
    h("button", { class: "ib", title: "Renomear", onclick: async () => { const n = await promptText({ title: "Nome do andar", value: L.name }); if (n?.trim()) { const old = L.name; pushCustom({ label: "Renomear andar", undo: () => (L.name = old), redo: () => (L.name = n.trim()), L }); store.emit("levels"); renderLayers(el); } } }, "✎"),
    doc.levels.length > 1 ? h("button", { class: "ib", title: "Excluir andar", onclick: async () => { if (await confirmDialog(`Excluir o andar "${L.name}" e tudo nele?`, { danger: true, ok: "Excluir" })) { const idx = doc.levels.indexOf(L); pushCustom({ label: "Excluir andar", undo: () => doc.levels.splice(idx, 0, L), redo: () => doc.levels.splice(doc.levels.indexOf(L), 1), L }); switchLevel(Math.max(0, idx - 1)); } } }, "×") : null,
  )));
  el.append(section("Andares", lv, h("div", { class: "row wrap" },
    button("Novo andar", async () => { const n = await promptText({ title: "Novo andar", value: `Andar ${doc.levels.length + 1}` }); if (!n) return; const NL = createLevel(doc, { name: n, kind: level().kind }); pushCustom({ label: "Novo andar", undo: () => doc.levels.splice(doc.levels.indexOf(NL), 1), redo: () => doc.levels.push(NL), L: level() }); switchLevel(doc.levels.length - 1); }, { small: true, icon: "plus" }),
  ), h("p", { class: "hint" }, "Page Up / Page Down trocam de andar. Cada andar é exportado separado.")));
}

export function switchLevel(i) {
  const doc = store.doc;
  i = Math.max(0, Math.min(doc.levels.length - 1, i));
  if (i === store.levelIndex && doc.levels[i]) { store.emit("levels"); return; }
  store.levelIndex = i;
  setSelection([]);
  store.emit("level-change");
  store.emit("levels");
  store.emit("tool-panel");
}
