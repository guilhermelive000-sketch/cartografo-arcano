// Cartógrafo Arcano — inicialização e interface principal.
import { store, level } from "./core/store.js";
import { checkForUpdates } from "./ui/update.js";
import { createDoc } from "./core/doc.js";
import { setAssetSizeFn } from "./core/ops.js";
import { assetSize, registerCustomAsset, removeCustomAssets } from "./assets/index.js";
import { Viewport, isTyping } from "./view/viewport.js";
import { TOOL_GROUPS, TOOLS } from "./tools/index.js";
import { h, icon, button, toast, modal } from "./ui/dom.js";
import { renderProps, renderLayers, switchLevel, noteEditor } from "./ui/props.js";
import { createAIPanel } from "./ui/ai-panel.js";
import { newMapDialog, mapSettingsDialog, exportDialog, aiSettingsDialog, aiGenerateDialog, shortcutsDialog, aboutDialog } from "./ui/dialogs.js";
import { saveDoc, openDoc, loadDoc, updateTitle, startAutosave, checkRecovery, confirmDiscard, clearAutosave } from "./io/files.js";
import { deleteSelection, duplicateSelection, copySelection, pasteClipboard, rotateSelection, setSelection, selectTool } from "./tools/select.js";
import { lightIcon, notePin } from "./tools/place.js";
import { loadFonts } from "./ui/fonts.js";
import { preloadLow, setEditorMaxRes } from "./render/textures.js";
import { findEntity } from "./core/ops.js";
import { TEX } from "./texgen/index.js";

setAssetSizeFn(assetSize);
store.toolOpts = {};
store.settings = { snapStep: 1, autosaveMin: 2, quality: "auto" };

const VERSION = window.api?.version || "1.0.0";

function buildUI() {
  const app = document.getElementById("app");
  app.innerHTML = "";

  // ---------- barra superior ----------
  const menus = {
    "Arquivo": [
      ["Novo mapa…", "Ctrl+N", () => newMapDialog()],
      ["Abrir…", "Ctrl+O", () => openDoc()],
      ["Abrir recente", null, null, "recent"],
      ["-"],
      ["Salvar", "Ctrl+S", () => saveDoc(false)],
      ["Salvar como…", "Ctrl+Shift+S", () => saveDoc(true)],
      ["-"],
      ["Exportar imagem / Foundry…", "Ctrl+E", () => exportDialog()],
      ["-"],
      ["Importar meus assets (pasta)…", null, () => importAssets()],
      ["-"],
      ["Sair", null, () => window.api.quit()],
    ],
    "Editar": [
      ["Desfazer", "Ctrl+Z", () => store.history.undo()],
      ["Refazer", "Ctrl+Y", () => store.history.redo()],
      ["-"],
      ["Copiar", "Ctrl+C", () => copySelection()],
      ["Colar", "Ctrl+V", () => pasteClipboard(mouseCell())],
      ["Duplicar", "Ctrl+D", () => duplicateSelection()],
      ["Apagar", "Del", () => deleteSelection()],
      ["Girar 90°", "R", () => rotateSelection(90)],
      ["-"],
      ["Selecionar tudo", "Ctrl+A", () => selectAll()],
      ["Limpar seleção", "Esc", () => setSelection([])],
    ],
    "Exibir": [
      ["Grade", "G", () => toggleView("grid")],
      ["Encaixe na grade", "S", () => toggleView("snap")],
      ["Iluminação", null, () => toggleView("lighting")],
      ["Telhados", null, () => toggleView("roofs")],
      ["Notas do mestre", null, () => toggleView("showNotes")],
      ["-"],
      ["Encaixe: célula inteira", null, () => setSnap(1)],
      ["Encaixe: meia célula", null, () => setSnap(0.5)],
      ["-"],
      ["Ajustar à tela", "Ctrl+0", () => store.viewport.fit()],
      ["Zoom 100%", "Ctrl+1", () => store.viewport.setZoom(50)],
      ["Qualidade da tela: leve (PC fraco)", null, () => setQuality(64)],
      ["Qualidade da tela: alta", null, () => setQuality(128)],
      ["Qualidade da tela: máxima", null, () => setQuality(256)],
    ],
    "Mapa": [
      ["Propriedades do mapa…", null, () => mapSettingsDialog()],
      ["Novo andar", null, () => { store.emit("show-tab", "layers"); }],
      ["Andar acima", "PgUp", () => switchLevel(store.levelIndex - 1)],
      ["Andar abaixo", "PgDn", () => switchLevel(store.levelIndex + 1)],
    ],
    "IA": [
      ["✦ Gerar mapa com IA…", null, () => aiGenerateDialog()],
      ["Assistente de IA", "Ctrl+K", () => { store.emit("show-ai"); store.emit("focus-ai"); }],
      ["-"],
      ["Configurar IA (provedor e chave)…", null, () => aiSettingsDialog()],
    ],
    "Ajuda": [
      ["Atalhos do teclado", "F1", () => shortcutsDialog()],
      ["Como importar no Foundry", null, () => foundryHelp()],
      ["Verificar atualizações…", null, () => checkForUpdates({ manual: true })],
      ["Página do projeto no GitHub", null, () => window.api.openExternal?.(window.api.repoUrl || "https://github.com/guilhermelive000-sketch/cartografo-arcano")],
      ["Sobre o Cartógrafo Arcano", null, () => aboutDialog()],
    ],
  };
  const menubar = h("nav", { class: "menubar" });
  let openMenu = null;
  const closeMenus = () => { openMenu?.remove(); openMenu = null; menubar.querySelectorAll(".mbtn.on").forEach((b) => b.classList.remove("on")); };
  for (const [name, items] of Object.entries(menus)) {
    const b = h("button", { class: "mbtn" }, name);
    const show = async () => {
      closeMenus();
      b.classList.add("on");
      const dd = h("div", { class: "dropdown" });
      for (const it of items) {
        if (it[0] === "-") { dd.append(h("div", { class: "sep" })); continue; }
        if (it[3] === "recent") {
          const rec = (await window.api.getRecent?.()) || [];
          const sub = h("div", { class: "submenu" }, rec.length ? rec.map((p) => h("button", { class: "ditem", onclick: () => { closeMenus(); openDoc(p); } }, h("span", {}, p.split(/[\\/]/).pop()), h("small", {}, p))) : h("div", { class: "ditem dis" }, "(nenhum)"));
          dd.append(h("div", { class: "ditem has-sub" }, h("span", {}, it[0]), h("span", { class: "k" }, "›"), sub));
          continue;
        }
        dd.append(h("button", { class: "ditem", onclick: () => { closeMenus(); it[2]?.(); } }, h("span", {}, it[0]), it[1] ? h("span", { class: "k" }, it[1]) : null));
      }
      const r = b.getBoundingClientRect();
      dd.style.left = r.left + "px"; dd.style.top = r.bottom + "px";
      document.body.append(dd);
      openMenu = dd;
    };
    b.addEventListener("click", (e) => { e.stopPropagation(); openMenu && b.classList.contains("on") ? closeMenus() : show(); });
    b.addEventListener("mouseenter", () => { if (openMenu && !b.classList.contains("on")) show(); });
    menubar.append(b);
  }
  document.addEventListener("mousedown", (e) => { if (openMenu && !openMenu.contains(e.target) && !menubar.contains(e.target)) closeMenus(); });

  const undoB = h("button", { class: "ib", title: "Desfazer (Ctrl+Z)", onclick: () => store.history.undo() }, icon("undo", 18));
  const redoB = h("button", { class: "ib", title: "Refazer (Ctrl+Y)", onclick: () => store.history.redo() }, icon("redo", 18));
  const vt = (key, ic, title) => { const b = h("button", { class: "ib tog", title, onclick: () => toggleView(key) }, icon(ic, 18)); b.dataset.key = key; return b; };
  const toggles = h("div", { class: "tgroup" }, vt("grid", "grid", "Grade (G)"), vt("snap", "magnet", "Encaixe na grade (S)"), vt("lighting", "bulb", "Iluminação"), vt("roofs", "roof", "Telhados"));
  const levelSel = h("select", { class: "levelsel", title: "Andar (Page Up / Page Down)" });
  levelSel.addEventListener("change", () => switchLevel(+levelSel.value));
  const zoomLbl = h("button", { class: "zoomlbl", title: "Ajustar à tela (Ctrl+0)", onclick: () => store.viewport.fit() }, "100%");
  const aiBtn = h("button", { class: "btn ai", onclick: () => { store.emit("show-ai"); store.emit("focus-ai"); } }, icon("sparkle", 16), h("span", {}, "Assistente IA"));
  const top = h("header", { class: "topbar" },
    h("div", { class: "brand" }, h("img", { src: "icon.png", alt: "" }), h("span", {}, "Cartógrafo Arcano")),
    menubar,
    h("div", { class: "spacer" }),
    h("div", { class: "tgroup" }, icon("level", 16), levelSel),
    h("div", { class: "tgroup" }, undoB, redoB),
    toggles,
    zoomLbl,
    aiBtn,
  );

  // ---------- ferramentas ----------
  const toolbar = h("aside", { class: "toolbar" });
  for (const g of TOOL_GROUPS) {
    const grp = h("div", { class: "tgrp" }, h("div", { class: "tglabel" }, g.name));
    for (const t of g.tools) grp.append(h("button", { class: "tool", dataset: { tool: t.id }, title: `${t.name} (${t.key})`, onclick: () => setTool(t.id) }, icon(t.icon, 22), h("span", { class: "tname" }, t.name.split(" (")[0])));
    toolbar.append(grp);
  }
  const toolTitle = h("div", { class: "ptitle big" });
  const toolBody = h("div", { class: "pbody" });
  const toolpanel = h("aside", { class: "toolpanel" }, toolTitle, toolBody);

  // ---------- centro ----------
  const canvas = h("canvas", { class: "mapcanvas", tabindex: 0 });
  const center = h("main", { class: "center" }, canvas);

  // ---------- painel direito ----------
  const tabs = h("div", { class: "tabs" });
  const tabBody = h("div", { class: "tabbody" });
  const propsEl = h("div", { class: "pbody" });
  const layersEl = h("div", { class: "pbody" });
  const aiEl = createAIPanel();
  const TABS = [["props", "Propriedades", propsEl], ["layers", "Camadas", layersEl], ["ai", "✦ IA", aiEl]];
  let curTab = "props";
  const showTab = (id) => {
    curTab = id;
    tabs.innerHTML = "";
    for (const [tid, label] of TABS) tabs.append(h("button", { class: "tab" + (tid === id ? " on" : "") + (tid === "ai" ? " ai" : ""), onclick: () => showTab(tid) }, label));
    tabBody.innerHTML = "";
    const el = TABS.find((t) => t[0] === id)[2];
    tabBody.append(el);
    if (id === "props") renderProps(propsEl);
    if (id === "layers") renderLayers(layersEl);
  };
  const right = h("aside", { class: "rightpanel" }, tabs, tabBody);

  // ---------- status ----------
  const coords = h("span", { class: "coords" }, "—");
  const hint = h("span", { class: "hintbar" });
  const saved = h("span", { class: "saved" });
  const status = h("footer", { class: "statusbar" }, coords, hint, saved);

  app.append(top, h("div", { class: "work" }, toolbar, toolpanel, center, right), status);

  // ---------- viewport ----------
  const vp = new Viewport(canvas);
  store.viewport = vp;
  vp.overlays.add((ctx, view) => {
    const L = level();
    const t = L.trace;
    if (t?.visible && t.src) {
      if (!traceImg || traceImg.src !== t.src) { traceImg = new Image(); traceImg.src = t.src; traceImg.onload = () => view.request(); }
      if (traceImg.complete) { ctx.save(); ctx.globalAlpha = t.opacity ?? 0.5; ctx.drawImage(traceImg, t.x, t.y, t.w, t.h); ctx.restore(); }
    }
    if (store.view.showLights && (store.tool === "light" || store.tool === "select")) for (const lt of L.lights) lightIcon(ctx, view, lt.x, lt.y, lt.color || "#ffb060", store.selection.some((s) => s.id === lt.id));
    if (store.view.showNotes) for (const n of L.notes) notePin(ctx, view, n.x, n.y, store.selection.some((s) => s.id === n.id) ? "#ffffff" : "#e9b949");
  });
  let traceImg = null;

  // ---------- eventos ----------
  store.on("selection", () => { if (curTab === "props") renderProps(propsEl); vp.request(); });
  store.on("doc-change", () => { if (curTab === "props" && store.selection.length) renderProps(propsEl); updateTitle(); updateUndo(); });
  store.on("history", () => { updateUndo(); updateTitle(); if (curTab === "props") renderProps(propsEl); });
  store.on("view-change", () => { refreshToggles(); if (curTab === "layers") renderLayers(layersEl); vp.request(); });
  store.on("zoom", (z) => (zoomLbl.textContent = Math.round((z / 50) * 100) + "%"));
  store.on("cursor", (p) => { coords.textContent = `x ${Math.floor(p.x)}  y ${Math.floor(p.y)}`; });
  store.on("hint", (t) => (hint.textContent = t));
  store.on("toast", (t) => toast(t, "info", 1500));
  store.on("tool-panel", () => renderToolPanel());
  store.on("trace-change", () => vp.request());
  store.on("show-ai", () => showTab("ai"));
  store.on("show-tab", (t) => showTab(t));
  store.on("levels", () => refreshLevels());
  store.on("level-change", () => { refreshLevels(); vp.invalidateAll(); });
  store.on("doc-loaded", () => { refreshLevels(); preloadDoc(); renderToolPanel(); if (curTab !== "ai") showTab(curTab); });
  store.on("saved", () => { clearAutosave(); updateSaved(); });
  store.on("edit-entity", ({ kind, id }) => {
    const e = findEntity(kind, id);
    if (!e) return;
    if (kind === "notes") { modal({ title: "Nota do mestre", width: 560, body: noteEditor(e) }); return; }
    setSelection([{ kind, id }]); showTab("props");
  });

  function refreshLevels() {
    levelSel.innerHTML = "";
    store.doc.levels.forEach((L, i) => levelSel.append(h("option", { value: i, selected: i === store.levelIndex }, `${i + 1}. ${L.name}`)));
    if (curTab === "layers") renderLayers(layersEl);
  }
  function refreshToggles() { toggles.querySelectorAll(".tog").forEach((b) => b.classList.toggle("on", !!store.view[b.dataset.key])); }
  function updateUndo() { undoB.disabled = !store.history.canUndo; redoB.disabled = !store.history.canRedo; updateSaved(); }
  function updateSaved() { saved.textContent = store.history.isDirty() ? "● não salvo" : store.filePath ? "✓ salvo" : ""; saved.className = "saved" + (store.history.isDirty() ? " dirty" : ""); }

  function renderToolPanel() {
    const t = TOOLS[store.tool];
    toolTitle.innerHTML = "";
    toolTitle.append(icon(t.icon, 18), h("span", {}, t.name), h("kbd", {}, t.key));
    toolBody.innerHTML = "";
    if (t.panel) t.panel(toolBody);
    toolBody.append(h("div", { class: "toolhint" }, t.hint));
  }

  window.setTool = setTool;
  function setTool(id) {
    if (!TOOLS[id]) return;
    if (store.tool !== id) store.prevTool = store.tool;
    store.tool = id;
    toolbar.querySelectorAll(".tool").forEach((b) => b.classList.toggle("on", b.dataset.tool === id));
    vp.setTool(TOOLS[id]);
    renderToolPanel();
  }

  // ---------- teclado ----------
  window.addEventListener("keydown", (e) => {
    if (isTyping(e) || document.querySelector(".modal-back")) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    const tool = TOOLS[store.tool];
    if (ctrl) {
      const map = {
        z: () => (e.shiftKey ? store.history.redo() : store.history.undo()), y: () => store.history.redo(),
        s: () => saveDoc(e.shiftKey), o: () => openDoc(), n: () => newMapDialog(), e: () => exportDialog(),
        c: () => copySelection(), v: () => pasteClipboard(mouseCell()), d: () => duplicateSelection(), a: () => selectAll(),
        k: () => { store.emit("show-ai"); store.emit("focus-ai"); }, 0: () => vp.fit(), 1: () => vp.setZoom(50),
      };
      if (map[k]) { e.preventDefault(); map[k](); }
      return;
    }
    if (tool?.onKey?.(e)) { e.preventDefault(); vp.request(); return; }
    if (k === "delete" || k === "backspace") { if (store.selection.length) { e.preventDefault(); deleteSelection(); } return; }
    if (k === "escape") { setSelection([]); return; }
    if (k === "f1") { e.preventDefault(); shortcutsDialog(); return; }
    if (k === "pageup") { e.preventDefault(); switchLevel(store.levelIndex - 1); return; }
    if (k === "pagedown") { e.preventDefault(); switchLevel(store.levelIndex + 1); return; }
    if (k === "g" && !e.altKey) { toggleView("grid"); return; }
    if (k === "s" && !e.altKey) { toggleView("snap"); return; }
    if (k === "x") { setTool(store.tool === "select" ? store.prevTool || "building" : "select"); return; }
    for (const t of Object.values(TOOLS)) if (t.key.toLowerCase() === k && !e.altKey) { setTool(t.id); return; }
  });

  // ---------- inicial ----------
  showTab("props");
  refreshLevels();
  refreshToggles();
  updateUndo();
  setTool("building");
  vp.fit();
  return { vp };
}

function mouseCell() { const m = store.viewport.mouse; return m?.inside ? [m.x, m.y] : null; }
function toggleView(key) { store.view[key] = !store.view[key]; store.emit("view-change"); toast(`${{ grid: "Grade", snap: "Encaixe", lighting: "Iluminação", roofs: "Telhados", showNotes: "Notas" }[key] || key}: ${store.view[key] ? "ligado" : "desligado"}`, "info", 1000); }
function setSnap(v) { store.settings.snapStep = v; window.api.setSetting?.("snapStep", v); toast(v === 1 ? "Encaixe na célula inteira" : "Encaixe em meia célula", "info", 1200); }
function setQuality(r) { setEditorMaxRes(r); store.settings.quality = r; window.api.setSetting?.("quality", r); store.viewport.invalidateAll(); toast("Qualidade da tela ajustada.", "info", 1200); }
function selectAll() {
  const L = level();
  const sel = [];
  for (const k of ["objects", "lights", "labels", "portals", "paths", "walls", "patterns", "roofs", "notes"]) for (const e of L[k]) sel.push({ kind: k, id: e.id });
  setSelection(sel);
  if (store.tool !== "select") window.setTool("select");
}
function preloadDoc() {
  const L = level();
  const ids = new Set(["_caustics"]);
  for (const ly of L.terrain.layers) ids.add(ly.tex);
  for (const b of L.buildings) ids.add(b.floor);
  preloadLow([...ids].filter((x) => TEX[x]));
}
function foundryHelp() {
  modal({ title: "Como levar o mapa para o Foundry", width: 560, body: h("ol", { class: "steps" },
    h("li", {}, "No Foundry, instale o módulo ", h("b", {}, "Universal Battlemap Importer"), " (Módulos Complementares → Instalar Módulo → busque por “Universal Battlemap”). Ele funciona no Foundry v13 e v14."),
    h("li", {}, "Ative o módulo no seu mundo."),
    h("li", {}, "No Cartógrafo: Arquivo → Exportar → formato ", h("b", {}, "Foundry / VTT (.dd2vtt)"), ", 100 px por célula, sem grade."),
    h("li", {}, "No Foundry, aba Cenas → botão ", h("b", {}, "Universal Battlemap Importer"), " → escolha o arquivo .dd2vtt. A cena vem com paredes, portas, janelas e luzes prontas."),
  ) });
}

async function importAssets() {
  const res = await window.api.pickAssetFolder?.();
  if (!res?.files?.length) { if (res) toast("Nenhuma imagem PNG/WebP/JPG encontrada nessa pasta.", "warn"); return; }
  let n = 0;
  for (const f of res.files.slice(0, 3000)) {
    try {
      const img = new Image();
      img.src = f.url;
      await img.decode();
      const bmp = await createImageBitmap(img);
      registerCustomAsset({ id: "custom:" + f.rel, name: f.name, img: bmp, ppc: res.ppc || 256, folder: f.folder });
      n++;
    } catch (e) { console.warn("asset", f.rel, e); }
  }
  toast(`${n} assets importados para “Meus assets”.`, "ok", 4000);
  store.emit("tool-panel");
}

// ---------- início ----------
async function boot() {
  try {
    const s = (await window.api.getSettings?.()) || {};
    Object.assign(store.settings, s);
    if (s.quality) setEditorMaxRes(+s.quality || 128);
  } catch {}
  store.doc = createDoc({ name: "Novo mapa", width: 30, height: 22, kind: "masmorra" });
  buildUI();
  loadDoc(store.doc);
  store.viewport.fit();
  startAutosave();
  loadFonts().then(() => store.viewport.invalidateAll(true));
  const recovered = await checkRecovery();
  if (!recovered && window.api.initialFile) { const f = await window.api.initialFile(); if (f) openDoc(f); }
  window.api.onBeforeClose?.(async () => { if (await confirmDiscard()) { await clearAutosave(); return true; } return false; });
  window.api.onOpenFile?.((p) => openDoc(p));
  if (store.viewport) store.viewport.fit();
  window.__carto = { store, TOOLS, level };
  document.body.classList.add("ready");
  setTimeout(() => checkForUpdates({ manual: false }).catch(() => {}), 8000);
}
boot().catch((e) => { console.error(e); document.body.innerHTML = `<pre style="color:#f88;padding:20px">Erro ao iniciar: ${e.stack || e}</pre>`; });
