// API simulada para testar no navegador (sem Electron)
(() => {
  const files = {}; const cfg = { ai: { provider: "anthropic", model: "claude-sonnet-5-6", vision: true }, key: "sk-test", settings: {} };
  window.__written = {};
  window.__aiCalls = [];
  const plan = {
    message: "Criei a Taverna do Javali Dourado com salão, cozinha, despensa e dois quartos.",
    ops: [
      { op: "map", width: 30, height: 22, kind: "masmorra", name: "Taverna do Javali Dourado", ambient: 0.25 },
      { op: "room", id: "salao", name: "Salão", x: 2, y: 2, w: 14, h: 10, floor: "tabuas", wall: "pedra" },
      { op: "room", id: "cozinha", name: "Cozinha", x: 16, y: 2, w: 7, h: 6, floor: "ladrilho", wall: "pedra" },
      { op: "room", id: "despensa", name: "Despensa", x: 16, y: 8, w: 7, h: 4, floor: "terra_batida", wall: "pedra" },
      { op: "room", id: "quarto_1", name: "Quarto 1", x: 2, y: 14, w: 6, h: 6, floor: "madeira_escura", wall: "madeira" },
      { op: "room", id: "quarto_2", name: "Quarto 2", x: 10, y: 14, w: 6, h: 6, floor: "madeira_escura", wall: "madeira" },
      { op: "door", between: ["salao", "cozinha"], type: "porta" },
      { op: "door", between: ["cozinha", "despensa"], type: "porta" },
      { op: "corridor", from: "salao", to: "quarto_1", width: 1, floor: "tabuas", wall: "madeira", door: "porta" },
      { op: "corridor", from: "salao", to: "quarto_2", width: 1, floor: "tabuas", wall: "madeira", door: "porta" },
      { op: "door", room: "salao", side: "o", type: "porta_dupla" },
      { op: "door", room: "salao", side: "n", type: "janela", count: 2 },
      { op: "furnish", room: "salao", theme: "taverna" },
      { op: "furnish", room: "cozinha", theme: "cozinha" },
      { op: "furnish", room: "despensa", theme: "deposito" },
      { op: "furnish", room: "quarto_1", theme: "quarto" },
      { op: "furnish", room: "quarto_2", theme: "quarto" },
      { op: "label", text: "Javali Dourado", x: 9, y: 1, size: 0.8 },
      { op: "note", room: "salao", title: "Salão", text: "O cheiro de cerveja e lenha queimada…" },
      { op: "light", x: 9, y: 7, preset: "lanterna" },
      { op: "objeto_inexistente" },
    ],
  };
  const assistReply = { message: "Coloquei um altar com velas na cozinha (só de teste).", ops: [{ op: "objects", asset: "velas", room: "cozinha", count: 2, arrange: "random" }, { op: "object", asset: "altarr", x: 19, y: 4 }] };
  const prog = new Set();
  const updProg = new Set();
  window.api = {
    version: "1.0.0-teste",
    setTitle: () => {}, quit: () => {}, initialFile: async () => null, openExternal: async () => {}, showInFolder: async () => {},
    onBeforeClose: () => {}, onOpenFile: () => {},
    getSettings: async () => cfg.settings, setSetting: async (k, v) => (cfg.settings[k] = v),
    getRecent: async () => Object.keys(files), addRecent: async () => {},
    saveFile: async ({ path, defaultName, data }) => { const p = path || "/mapas/" + defaultName; files[p] = data; window.__written[p] = data.length; return { path: p }; },
    openFile: async ({ path }) => { const p = path || Object.keys(files)[0]; return p ? { path: p, data: files[p] } : null; },
    chooseSavePath: async ({ defaultName }) => "/export/" + defaultName,
    writeFile: async (p, d) => { window.__written[p] = typeof d === "string" ? d.length : d.byteLength; window.__lastWrite = d; return true; },
    pngStart: async () => 1, pngRows: async () => true, pngEnd: async () => true,
    cacheRead: async () => null, cacheWrite: async () => true,
    autosaveWrite: async () => true, autosaveRead: async () => null, autosaveClear: async () => true,
    pickAssetFolder: async () => null,
    aiGetConfig: async () => ({ ...cfg.ai, hasKey: true }), aiSetConfig: async (c) => Object.assign(cfg.ai, c),
    aiStatus: async () => ({ configured: true, provider: "anthropic", providerName: "Claude", model: "claude-sonnet-5-6", vision: true }),
    aiRequest: async (a) => { window.__aiCalls.push(a); for (const f of prog) f({ phase: "texto", chars: 1200 }); await new Promise((r) => setTimeout(r, 200)); const gen = a.system.includes("gerar um mapa NOVO"); return { text: JSON.stringify(gen ? plan : assistReply), usage: {} }; },
    aiTest: async () => ({ ok: true, text: "OK" }), aiListModels: async () => ({ models: ["claude-sonnet-5-6", "claude-haiku-5-5"] }),
    onAIProgress: (f) => { prog.add(f); return () => prog.delete(f); },
    repoUrl: "https://github.com/guilhermelive000-sketch/cartografo-arcano",
    updateCheck: async ({ manual } = {}) => {
      window.__updChecks = (window.__updChecks || 0) + 1;
      const mode = window.__updMode || "same";
      if (mode === "error") return { error: "Sem conexão com o GitHub. Verifique a internet e tente de novo." };
      if (mode === "throttled" && !manual) return { throttled: true };
      const newer = mode === "newer";
      return { current: "1.0.1", latest: newer ? "1.0.2" : "1.0.1", newer, notes: "\n- Atualização automática.\n- Link para o GitHub.\n", page: "https://github.com/x/y/releases/tag/v1.0.2", setup: { name: "Cartografo-Arcano-Setup-1.0.2.exe", size: 113049117, url: "https://github.com/guilhermelive000-sketch/cartografo-arcano/releases/download/v1.0.2/Cartografo-Arcano-Setup-1.0.2.exe" }, portable: null, isPortable: false, canInstall: true, auto: true, skipped: false };
    },
    updateSettings: async (pt) => { window.__updSettings = Object.assign(window.__updSettings || {}, pt); return window.__updSettings; },
    updateDownload: async (a) => { window.__updDownloaded = a; for (let i = 1; i <= 5; i++) { await new Promise((r) => setTimeout(r, 80)); for (const f of updProg) f({ p: i / 5, got: (a.size * i) / 5, total: a.size }); } return { ok: true, size: a.size }; },
    updateInstall: async () => { window.__updInstalled = true; return { ok: true }; },
    onUpdateProgress: (f) => { updProg.add(f); return () => updProg.delete(f); },
  };
})();
