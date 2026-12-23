// Cartógrafo Arcano — processo principal (Electron).
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, safeStorage, Menu, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const ai = require("./ai");
const updater = require("./updater");
const { PngWriter } = require("./png");

protocol.registerSchemesAsPrivileged([{ scheme: "carto", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const APP_DIR = path.join(__dirname, "..", "app");
const ICON = path.join(APP_DIR, "icon.png");
let win = null;
let forceClose = false;
let pendingOpen = null;
const allowedAssetDirs = new Set();

// ---------- configuração ----------
const cfgPath = () => path.join(app.getPath("userData"), "config.json");
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgPath(), "utf8")); } catch { return {}; } }
function writeCfg(c) { fs.mkdirSync(path.dirname(cfgPath()), { recursive: true }); fs.writeFileSync(cfgPath(), JSON.stringify(c, null, 2)); }
function getKey() {
  const c = readCfg();
  if (!c.aiKeyEnc) return "";
  try { const buf = Buffer.from(c.aiKeyEnc, "base64"); return c.aiKeyPlain ? buf.toString("utf8") : safeStorage.decryptString(buf); } catch { return ""; }
}
function setKey(key) {
  const c = readCfg();
  if (!key) { delete c.aiKeyEnc; delete c.aiKeyPlain; }
  else if (safeStorage.isEncryptionAvailable()) { c.aiKeyEnc = safeStorage.encryptString(key).toString("base64"); delete c.aiKeyPlain; }
  else { c.aiKeyEnc = Buffer.from(key, "utf8").toString("base64"); c.aiKeyPlain = true; }
  writeCfg(c);
}
function aiCfg() { const c = readCfg(); return { provider: "anthropic", model: "", baseUrl: "", vision: true, ...(c.ai || {}), key: getKey() }; }

// ---------- janela ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1100, minHeight: 680, show: false,
    backgroundColor: "#121318", title: "Cartógrafo Arcano", icon: ICON,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  win.loadURL("carto://app/index.html");
  win.on("close", (e) => {
    if (forceClose) return;
    e.preventDefault();
    win.webContents.send("before-close");
    setTimeout(() => { if (!forceClose && win && !win.isDestroyed() && win.webContents.isCrashed?.()) { forceClose = true; win.close(); } }, 3000);
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("carto://")) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
}

function fileFromArgs(argv) { return argv.find((a) => /\.cartografo$/i.test(a) && fs.existsSync(a)) || null; }

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (e, argv) => {
    const f = fileFromArgs(argv);
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); if (f) win.webContents.send("open-file", f); }
  });
  app.whenReady().then(() => {
    protocol.handle("carto", async (req) => {
      const u = new URL(req.url);
      if (u.host === "app") {
        let p = decodeURIComponent(u.pathname);
        const full = path.normalize(path.join(APP_DIR, p));
        if (!full.startsWith(APP_DIR)) return new Response("negado", { status: 403 });
        return sendFile(full);
      }
      if (u.host === "asset") {
        const full = path.normalize(decodeURIComponent(u.pathname.slice(1)));
        if (![...allowedAssetDirs].some((d) => full.startsWith(d))) return new Response("negado", { status: 403 });
        return sendFile(full);
      }
      return new Response("não encontrado", { status: 404 });
    });
    pendingOpen = fileFromArgs(process.argv);
    createWindow();
    setTimeout(() => updater.cleanup(), 30000);
  });
  app.on("window-all-closed", () => app.quit());
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".txt": "text/plain" };
async function sendFile(full) {
  try {
    const data = await fs.promises.readFile(full);
    return new Response(data, { headers: { "content-type": MIME[path.extname(full).toLowerCase()] || "application/octet-stream" } });
  } catch { return new Response("não encontrado", { status: 404 }); }
}

// ---------- IPC ----------
ipcMain.handle("version", () => app.getVersion());
ipcMain.on("set-title", (e, t) => win?.setTitle(t));
ipcMain.on("close-ok", () => { forceClose = true; win?.close(); });
ipcMain.handle("quit", () => win?.close());
ipcMain.handle("initial-file", () => { const f = pendingOpen; pendingOpen = null; return f; });
ipcMain.handle("open-external", (e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle("show-in-folder", (e, p) => shell.showItemInFolder(p));

ipcMain.handle("get-settings", () => readCfg().settings || {});
ipcMain.handle("set-setting", (e, k, v) => { const c = readCfg(); c.settings = { ...(c.settings || {}), [k]: v }; writeCfg(c); });
ipcMain.handle("get-recent", () => (readCfg().recent || []).filter((p) => fs.existsSync(p)));
ipcMain.handle("add-recent", (e, p) => { const c = readCfg(); c.recent = [p, ...(c.recent || []).filter((x) => x !== p)].slice(0, 10); writeCfg(c); app.addRecentDocument?.(p); });

ipcMain.handle("save-file", async (e, { path: p, defaultName, filters, data }) => {
  let target = p;
  if (!target) {
    const r = await dialog.showSaveDialog(win, { title: "Salvar mapa", defaultPath: path.join(app.getPath("documents"), defaultName || "mapa.cartografo"), filters });
    if (r.canceled || !r.filePath) return null;
    target = r.filePath;
  }
  if (fs.existsSync(target)) { try { fs.copyFileSync(target, target + ".bak"); } catch {} }
  const tmp = target + ".tmp";
  fs.writeFileSync(tmp, data, "utf8");
  fs.renameSync(tmp, target);
  return { path: target };
});
ipcMain.handle("open-file", async (e, { path: p, filters }) => {
  let target = p;
  if (!target) {
    const r = await dialog.showOpenDialog(win, { title: "Abrir mapa", defaultPath: app.getPath("documents"), filters, properties: ["openFile"] });
    if (r.canceled || !r.filePaths[0]) return null;
    target = r.filePaths[0];
  }
  return { path: target, data: fs.readFileSync(target, "utf8") };
});
ipcMain.handle("choose-save-path", async (e, { defaultName, filters }) => {
  const c = readCfg();
  const r = await dialog.showSaveDialog(win, { title: "Exportar", defaultPath: path.join(c.lastExportDir || app.getPath("pictures"), defaultName), filters });
  if (r.canceled || !r.filePath) return null;
  c.lastExportDir = path.dirname(r.filePath); writeCfg(c);
  return r.filePath;
});
ipcMain.handle("write-file", (e, p, data) => { fs.writeFileSync(p, typeof data === "string" ? data : Buffer.from(data)); return true; });

// PNG gigante em faixas
const pngJobs = new Map();
let pngSeq = 0;
ipcMain.handle("png-start", (e, p, w, h) => { const id = ++pngSeq; pngJobs.set(id, new PngWriter(p, w, h)); return id; });
ipcMain.handle("png-rows", async (e, id, rows) => { await pngJobs.get(id).addRows(rows); return true; });
ipcMain.handle("png-end", async (e, id) => { await pngJobs.get(id).end(); pngJobs.delete(id); return true; });

// cache de texturas
const texDir = () => path.join(app.getPath("userData"), "texcache");
ipcMain.handle("cache-read", async (e, key) => { try { return await fs.promises.readFile(path.join(texDir(), key.replace(/[^a-z0-9_@.-]/gi, "_") + ".png")); } catch { return null; } });
ipcMain.handle("cache-write", async (e, key, data) => { try { await fs.promises.mkdir(texDir(), { recursive: true }); await fs.promises.writeFile(path.join(texDir(), key.replace(/[^a-z0-9_@.-]/gi, "_") + ".png"), Buffer.from(data)); } catch {} return true; });

// salvamento automático
const autoPath = () => path.join(app.getPath("userData"), "autosave.cartografo");
ipcMain.handle("autosave-write", (e, data, origPath) => { fs.writeFileSync(autoPath(), data, "utf8"); const c = readCfg(); c.autosave = { time: Date.now(), path: origPath || "" }; writeCfg(c); return true; });
ipcMain.handle("autosave-read", () => { try { const c = readCfg(); if (!c.autosave || !fs.existsSync(autoPath())) return null; return { data: fs.readFileSync(autoPath(), "utf8"), time: c.autosave.time, path: c.autosave.path || null }; } catch { return null; } });
ipcMain.handle("autosave-clear", () => { try { fs.unlinkSync(autoPath()); } catch {} const c = readCfg(); delete c.autosave; writeCfg(c); return true; });

// assets do usuário
ipcMain.handle("pick-asset-folder", async () => {
  const r = await dialog.showOpenDialog(win, { title: "Escolha a pasta com seus assets (PNG/WebP)", properties: ["openDirectory"] });
  if (r.canceled || !r.filePaths[0]) return null;
  const root = path.normalize(r.filePaths[0]);
  allowedAssetDirs.add(root);
  const files = [];
  const walk = (dir, depth) => {
    if (depth > 6 || files.length >= 3000) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, depth + 1);
      else if (/\.(png|webp|jpe?g)$/i.test(ent.name)) {
        const rel = path.relative(root, full);
        files.push({ rel: rel.replace(/\\/g, "/"), name: ent.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), folder: path.dirname(rel).split(path.sep)[0] || "", url: "carto://asset/" + encodeURIComponent(full) });
      }
    }
  };
  walk(root, 0);
  return { root, files, ppc: 256 };
});

// IA
ipcMain.handle("ai-get-config", () => { const c = aiCfg(); return { provider: c.provider, model: c.model, baseUrl: c.baseUrl, vision: c.vision, hasKey: !!c.key }; });
ipcMain.handle("ai-set-config", (e, cfg) => {
  const c = readCfg();
  c.ai = { provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl, vision: cfg.vision !== false };
  writeCfg(c);
  if (cfg.key !== undefined) setKey(cfg.key);
  return true;
});
ipcMain.handle("ai-status", () => {
  const c = aiCfg();
  const P = ai.PROVIDERS[c.provider];
  const configured = !!P && (P.noKey || c.provider === "custom" ? !!(c.baseUrl || P.base) : !!c.key);
  return { configured, provider: c.provider, providerName: P?.name || "", model: c.model || P?.defaultModel || "", vision: c.vision };
});
ipcMain.handle("ai-request", async (e, args) => {
  try {
    const res = await ai.request(aiCfg(), args, (p) => { try { e.sender.send("ai-progress", p); } catch {} });
    return res;
  } catch (err) { return { error: err.message || String(err) }; }
});
ipcMain.handle("ai-test", async () => {
  try {
    const r = await ai.request(aiCfg(), { system: "Responda apenas com a palavra OK.", messages: [{ role: "user", content: "Teste de conexão. Responda OK." }], maxTokens: 2000 });
    return { ok: true, text: r.text.trim() || "(resposta vazia)" };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle("ai-list-models", async () => { try { return { models: await ai.listModels(aiCfg()) }; } catch (err) { return { error: err.message }; } });

// ---------- atualização automática (releases do GitHub) ----------
ipcMain.handle("update-check", async (e, { manual = false } = {}) => {
  const c = readCfg();
  const u = c.updates || {};
  if (!manual) {
    if (u.auto === false) return { throttled: true };
    if (u.lastCheck && Date.now() - u.lastCheck < 4 * 3600 * 1000 && !process.env.CARTO_FAKE_VERSION) return { throttled: true };
  }
  try {
    const info = await updater.check();
    c.updates = { ...u, lastCheck: Date.now() };
    writeCfg(c);
    info.skipped = !manual && !!info.latest && u.skip === info.latest;
    info.auto = u.auto !== false;
    return info;
  } catch (err) { return { error: err.message }; }
});
ipcMain.handle("update-settings", (e, patch = {}) => {
  const c = readCfg();
  const clean = {};
  if ("auto" in patch) clean.auto = !!patch.auto;
  if ("skip" in patch) clean.skip = patch.skip ? String(patch.skip).slice(0, 20) : null;
  c.updates = { ...(c.updates || {}), ...clean };
  writeCfg(c);
  return { auto: c.updates.auto !== false, skip: c.updates.skip || null };
});
ipcMain.handle("update-download", async (e, asset) => {
  try {
    const r = await updater.download(asset, (p, got, total) => { if (!e.sender.isDestroyed()) e.sender.send("update-progress", { p, got, total }); });
    return { ok: true, size: r.size };
  } catch (err) { return { error: err.message }; }
});
ipcMain.handle("update-install", () => {
  try { updater.install(); } catch (err) { return { error: err.message }; }
  forceClose = true;
  setTimeout(() => app.exit(0), 500);
  return { ok: true };
});
