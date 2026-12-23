// Desfazer / refazer com transações (várias mudanças = um passo).
export class History {
  constructor(onApply) {
    this.undoStack = [];
    this.redoStack = [];
    this.tx = null;
    this.limit = 300;
    this.onApply = onApply || (() => {});
    this.savedMarker = null;
  }
  push(rec) {
    if (this.tx) { this.tx.recs.push(rec); return; }
    this.undoStack.push(rec);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
    this.onApply({ type: "push", rec });
  }
  begin(label) {
    if (this.tx) { this.tx.depth++; return; }
    this.tx = { label, recs: [], depth: 1 };
  }
  commit() {
    if (!this.tx) return;
    if (--this.tx.depth > 0) return;
    const { label, recs } = this.tx;
    this.tx = null;
    if (!recs.length) return;
    let dirty = [];
    for (const r of recs) {
      if (r.dirty === "all") { dirty = "all"; break; }
      if (r.dirty) dirty.push(...[].concat(r.dirty));
    }
    const kinds = recs.some((r) => !r.kinds) ? null : [...new Set(recs.flatMap((r) => r.kinds))];
    this.push({
      label,
      dirty,
      kinds,
      levelId: recs[0].levelId,
      undo() { for (let i = recs.length - 1; i >= 0; i--) recs[i].undo(); },
      redo() { for (const r of recs) r.redo(); },
    });
  }
  cancel() {
    if (!this.tx) return;
    const recs = this.tx.recs;
    this.tx = null;
    for (let i = recs.length - 1; i >= 0; i--) recs[i].undo();
  }
  run(label, fn) {
    this.begin(label);
    try { const r = fn(); this.commit(); return r; }
    catch (e) { this.cancel(); throw e; }
  }
  undo() {
    const rec = this.undoStack.pop();
    if (!rec) return null;
    rec.undo();
    this.redoStack.push(rec);
    this.onApply({ type: "undo", rec });
    return rec;
  }
  redo() {
    const rec = this.redoStack.pop();
    if (!rec) return null;
    rec.redo();
    this.undoStack.push(rec);
    this.onApply({ type: "redo", rec });
    return rec;
  }
  clear() { this.undoStack.length = 0; this.redoStack.length = 0; this.tx = null; this.markSaved(); }
  markSaved() { this.savedMarker = this.undoStack[this.undoStack.length - 1] || null; }
  isDirty() { return (this.undoStack[this.undoStack.length - 1] || null) !== this.savedMarker; }
  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
}
