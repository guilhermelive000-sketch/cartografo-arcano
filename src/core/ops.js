// Todas as mudanças no mapa passam por aqui (com desfazer e aviso para redesenhar).
import { store, level } from "./store.js";
import { entityBounds } from "./doc.js";

let assetSizeFn = () => [1, 1];
export function setAssetSizeFn(fn) { assetSizeFn = fn; }
export const boundsOf = (coll, e) => entityBounds(coll, e, assetSizeFn);

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export function notify(levelId, rects, kinds) {
  store.emit("doc-change", { levelId, rects, kinds });
}

function push(rec) {
  store.history.push(rec);
  notify(rec.levelId, rec.dirty, rec.kinds);
}

export function addEntity(coll, ent, L = level()) {
  const rec = {
    levelId: L.id, kinds: [coll], dirty: [boundsOf(coll, ent)],
    undo() { const i = L[coll].indexOf(ent); if (i >= 0) L[coll].splice(i, 1); },
    redo() { L[coll].push(ent); },
  };
  rec.redo();
  push(rec);
  return ent;
}

export function addEntities(coll, ents, L = level()) {
  if (!ents.length) return ents;
  const rec = {
    levelId: L.id, kinds: [coll], dirty: ents.map((e) => boundsOf(coll, e)),
    undo() { for (const e of ents) { const i = L[coll].indexOf(e); if (i >= 0) L[coll].splice(i, 1); } },
    redo() { L[coll].push(...ents); },
  };
  rec.redo();
  push(rec);
  return ents;
}

export function removeEntities(coll, ids, L = level()) {
  const set = new Set(ids);
  const removed = [];
  L[coll].forEach((e, i) => { if (set.has(e.id)) removed.push({ e, i }); });
  if (!removed.length) return [];
  const rec = {
    levelId: L.id, kinds: [coll], dirty: removed.map(({ e }) => boundsOf(coll, e)),
    undo() { for (const { e, i } of removed) L[coll].splice(Math.min(i, L[coll].length), 0, e); },
    redo() { for (const { e } of removed) { const k = L[coll].indexOf(e); if (k >= 0) L[coll].splice(k, 1); } },
  };
  rec.redo();
  push(rec);
  return removed.map((r) => r.e);
}

export function updateEntity(coll, ent, patch, L = level()) {
  if (typeof ent === "string") ent = L[coll].find((e) => e.id === ent);
  if (!ent) return null;
  const before = {}, after = clone(patch);
  for (const k of Object.keys(patch)) before[k] = clone(ent[k]);
  const b0 = boundsOf(coll, ent);
  const apply = (vals) => { for (const k of Object.keys(vals)) { if (vals[k] === undefined) delete ent[k]; else ent[k] = clone(vals[k]); } };
  apply(after);
  const b1 = boundsOf(coll, ent);
  push({ levelId: L.id, kinds: [coll], dirty: [b0, b1], undo() { apply(before); }, redo() { apply(after); } });
  return ent;
}

// Atualiza várias entidades de uma vez (ex.: mover seleção).
export function updateMany(items, L = level()) {
  // items: [{coll, ent, patch}]
  if (!items.length) return;
  store.history.begin("Editar");
  try { for (const it of items) updateEntity(it.coll, it.ent, it.patch, L); }
  finally { store.history.commit(); }
}

export function replaceCollection(coll, newList, dirtyRects, L = level()) {
  const oldList = L[coll].slice();
  const rec = {
    levelId: L.id, kinds: [coll], dirty: dirtyRects,
    undo() { L[coll].length = 0; L[coll].push(...oldList); },
    redo() { L[coll].length = 0; L[coll].push(...newList); },
  };
  rec.redo();
  push(rec);
}

// Propriedade do andar (ex.: ambient, terrain.layers[2].tex). path: ["ambient","brightness"]
export function setLevelProp(path, value, L = level(), kinds = null) {
  let obj = L;
  for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]];
  const key = path[path.length - 1];
  const before = clone(obj[key]), after = clone(value);
  const rec = {
    levelId: L.id, kinds, dirty: "all",
    undo() { obj[key] = clone(before); },
    redo() { obj[key] = clone(after); },
  };
  rec.redo();
  push(rec);
}

export function setDocProp(path, value) {
  const doc = store.doc;
  let obj = doc;
  for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]];
  const key = path[path.length - 1];
  const before = clone(obj[key]), after = clone(value);
  const rec = {
    levelId: level().id, kinds: null, dirty: "all",
    undo() { obj[key] = clone(before); },
    redo() { obj[key] = clone(after); },
  };
  rec.redo();
  push(rec);
}

// Traço de pincel em máscara(s): recs vindos de Mask.endStroke()
export function pushMaskStroke(label, maskRecs, kinds, L = level()) {
  const recs = maskRecs.filter(Boolean);
  if (!recs.length) return;
  const dirty = recs.map((r) => r.rectCells);
  push({
    label, levelId: L.id, kinds, dirty,
    undo() { for (const r of recs) r.undo(); },
    redo() { for (const r of recs) r.redo(); },
  });
}

// Registro genérico (ex.: mudanças estruturais com funções próprias)
export function pushCustom({ label, undo, redo, dirty = "all", kinds = null, L = level(), applyNow = true }) {
  if (applyNow) redo();
  push({ label, levelId: L.id, kinds, dirty, undo, redo });
}

export const findEntity = (coll, id, L = level()) => L[coll].find((e) => e.id === id);
