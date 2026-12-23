// Estado global do editor + eventos.
import { History } from "./history.js";

const listeners = new Map();

export const store = {
  doc: null,
  levelIndex: 0,
  tool: "select",
  prevTool: "building",
  selection: [], // [{kind, id}]
  filePath: null,
  view: {
    grid: true,
    snap: true,
    lighting: true,
    roofs: true,
    showLights: true,
    showNotes: true,
    hiddenLayers: new Set(),
  },
  settings: {},
  history: null,
  on(evt, fn) {
    if (!listeners.has(evt)) listeners.set(evt, new Set());
    listeners.get(evt).add(fn);
    return () => listeners.get(evt)?.delete(fn);
  },
  emit(evt, data) {
    const set = listeners.get(evt);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data); } catch (e) { console.error("[cartografo] evento", evt, e); }
    }
  },
};

store.history = new History(({ type, rec }) => {
  if (type === "undo" || type === "redo") {
    store.emit("doc-change", { levelId: rec.levelId, rects: rec.dirty || "all", kinds: rec.kinds || null, history: type });
  }
  store.emit("history", { type });
});

export const level = () => store.doc.levels[store.levelIndex];
export const findLevel = (id) => store.doc.levels.find((l) => l.id === id);
