// Salvar, abrir, novo mapa, salvamento automático.
import { store } from "../core/store.js";
import { createDoc, serializeDoc, deserializeDoc } from "../core/doc.js";
import { toast, confirmDialog } from "../ui/dom.js";

export function loadDoc(doc, path = null) {
  store.doc = doc;
  store.levelIndex = 0;
  store.selection = [];
  store.filePath = path;
  store.history.clear();
  store.emit("doc-loaded", doc);
  store.emit("level-change");
  store.emit("selection", []);
  updateTitle();
}

export function updateTitle() {
  const d = store.doc;
  const name = store.filePath ? store.filePath.split(/[\\/]/).pop() : (d?.name || "Novo mapa");
  const dirty = store.history.isDirty() ? "• " : "";
  document.title = `${dirty}${name} — Cartógrafo Arcano`;
  window.api?.setTitle?.(document.title);
}

export async function confirmDiscard() {
  if (!store.history.isDirty()) return true;
  return confirmDialog("Há alterações não salvas neste mapa. Deseja descartá-las?", { title: "Alterações não salvas", ok: "Descartar", danger: true });
}

export async function saveDoc(asNew = false) {
  const doc = store.doc;
  try {
    const text = await serializeDoc(doc);
    const res = await window.api.saveFile({
      path: asNew ? null : store.filePath,
      defaultName: (doc.name || "mapa").replace(/[\\/:*?"<>|]+/g, "_") + ".cartografo",
      filters: [{ name: "Mapa do Cartógrafo Arcano", extensions: ["cartografo"] }],
      data: text,
    });
    if (!res?.path) return false;
    store.filePath = res.path;
    store.history.markSaved();
    updateTitle();
    window.api.addRecent?.(res.path);
    toast("Mapa salvo.", "ok", 1800);
    store.emit("saved", res.path);
    return true;
  } catch (e) {
    console.error(e);
    toast("Não consegui salvar: " + e.message, "error", 6000);
    return false;
  }
}

export async function openDoc(path = null) {
  if (!(await confirmDiscard())) return false;
  try {
    const res = await window.api.openFile({ path, filters: [{ name: "Mapa do Cartógrafo Arcano", extensions: ["cartografo", "json"] }] });
    if (!res?.data) return false;
    const doc = await deserializeDoc(res.data);
    loadDoc(doc, res.path);
    window.api.addRecent?.(res.path);
    store.viewport?.fit();
    toast(`Aberto: ${res.path.split(/[\\/]/).pop()}`, "ok", 2000);
    return true;
  } catch (e) {
    console.error(e);
    toast("Não consegui abrir: " + e.message, "error", 6000);
    return false;
  }
}

export function newDoc(opts) {
  loadDoc(createDoc(opts));
  store.viewport?.fit();
}

// ---- salvamento automático (recuperação após queda) ----
let lastAuto = 0;
export function startAutosave() {
  setInterval(async () => {
    if (!store.doc || !store.history.isDirty()) return;
    const ms = (store.settings.autosaveMin || 2) * 60000;
    if (Date.now() - lastAuto < ms) return;
    lastAuto = Date.now();
    try { await window.api.autosaveWrite(await serializeDoc(store.doc), store.filePath || ""); } catch (e) { console.warn("autosave", e); }
  }, 15000);
}
export async function clearAutosave() { try { await window.api.autosaveClear(); } catch {} }
export async function checkRecovery() {
  try {
    const r = await window.api.autosaveRead();
    if (!r?.data) return false;
    const ok = await confirmDialog(`Encontrei um mapa que não foi salvo (de ${new Date(r.time).toLocaleString("pt-BR")}). Quer recuperá-lo?`, { title: "Recuperar mapa", ok: "Recuperar" });
    if (!ok) { await clearAutosave(); return false; }
    const doc = await deserializeDoc(r.data);
    loadDoc(doc, r.path || null);
    store.history.savedMarker = "recuperado"; // marca como não salvo
    updateTitle();
    return true;
  } catch (e) { console.warn(e); return false; }
}
