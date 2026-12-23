// Ponte segura entre a página e o processo principal.
const { contextBridge, ipcRenderer } = require("electron");
const pkg = require("../package.json");

let beforeClose = null;
ipcRenderer.on("before-close", async () => {
  let ok = true;
  try { if (beforeClose) ok = await beforeClose(); } catch { ok = true; }
  if (ok) ipcRenderer.send("close-ok");
});
let openFileCb = null;
ipcRenderer.on("open-file", (e, p) => openFileCb?.(p));
const progressCbs = new Set();
ipcRenderer.on("ai-progress", (e, p) => { for (const cb of progressCbs) cb(p); });
const updProgressCbs = new Set();
ipcRenderer.on("update-progress", (e, p) => { for (const cb of updProgressCbs) cb(p); });

contextBridge.exposeInMainWorld("api", {
  version: pkg.version,
  setTitle: (t) => ipcRenderer.send("set-title", t),
  quit: () => ipcRenderer.invoke("quit"),
  initialFile: () => ipcRenderer.invoke("initial-file"),
  openExternal: (u) => ipcRenderer.invoke("open-external", u),
  showInFolder: (p) => ipcRenderer.invoke("show-in-folder", p),
  onBeforeClose: (fn) => (beforeClose = fn),
  onOpenFile: (fn) => (openFileCb = fn),
  getSettings: () => ipcRenderer.invoke("get-settings"),
  setSetting: (k, v) => ipcRenderer.invoke("set-setting", k, v),
  getRecent: () => ipcRenderer.invoke("get-recent"),
  addRecent: (p) => ipcRenderer.invoke("add-recent", p),
  saveFile: (o) => ipcRenderer.invoke("save-file", o),
  openFile: (o) => ipcRenderer.invoke("open-file", o),
  chooseSavePath: (o) => ipcRenderer.invoke("choose-save-path", o),
  writeFile: (p, d) => ipcRenderer.invoke("write-file", p, d),
  pngStart: (p, w, h) => ipcRenderer.invoke("png-start", p, w, h),
  pngRows: (id, rows) => ipcRenderer.invoke("png-rows", id, rows),
  pngEnd: (id) => ipcRenderer.invoke("png-end", id),
  cacheRead: (k) => ipcRenderer.invoke("cache-read", k),
  cacheWrite: (k, d) => ipcRenderer.invoke("cache-write", k, d),
  autosaveWrite: (d, p) => ipcRenderer.invoke("autosave-write", d, p),
  autosaveRead: () => ipcRenderer.invoke("autosave-read"),
  autosaveClear: () => ipcRenderer.invoke("autosave-clear"),
  pickAssetFolder: () => ipcRenderer.invoke("pick-asset-folder"),
  aiGetConfig: () => ipcRenderer.invoke("ai-get-config"),
  aiSetConfig: (c) => ipcRenderer.invoke("ai-set-config", c),
  aiStatus: () => ipcRenderer.invoke("ai-status"),
  aiRequest: (a) => ipcRenderer.invoke("ai-request", a),
  aiTest: () => ipcRenderer.invoke("ai-test"),
  aiListModels: () => ipcRenderer.invoke("ai-list-models"),
  onAIProgress: (fn) => { progressCbs.add(fn); return () => progressCbs.delete(fn); },
  updateCheck: (o) => ipcRenderer.invoke("update-check", o),
  updateSettings: (p) => ipcRenderer.invoke("update-settings", p),
  updateDownload: (a) => ipcRenderer.invoke("update-download", a),
  updateInstall: () => ipcRenderer.invoke("update-install"),
  onUpdateProgress: (fn) => { updProgressCbs.add(fn); return () => updProgressCbs.delete(fn); },
  repoUrl: "https://github.com/guilhermelive000-sketch/cartografo-arcano",
});
