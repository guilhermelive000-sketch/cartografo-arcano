// Testa a atualização automática no Electron real contra o GitHub.
// Uso: CARTO_FAKE_VERSION=1.0.0 [PROBE_DOWNLOAD=1] xvfb-run electron --no-sandbox test/probe-update.js
const { app } = require("electron");
app.on("browser-window-created", (_, win) => {
  win.webContents.once("did-finish-load", async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      for (let i = 0; i < 150; i++) { if (await js("document.body.classList.contains('ready')")) break; await sleep(200); }
      const info = await js("window.api.updateCheck({ manual: true })");
      console.log("CHECK:", JSON.stringify(info, null, 1).slice(0, 1500));
      if (process.env.PROBE_DOWNLOAD && info.setup) {
        const t0 = Date.now();
        await js("window.__p = []; window.api.onUpdateProgress((p) => window.__p.push(p.p)); true");
        const r = await js(`window.api.updateDownload(${JSON.stringify(info.setup)})`);
        const p = await js("window.__p");
        console.log("DOWNLOAD:", JSON.stringify(r), `${((Date.now() - t0) / 1000).toFixed(1)}s`, "eventos de progresso:", p.length, "último:", p[p.length - 1]);
        const bad = await js(`window.api.updateDownload(${JSON.stringify({ ...info.setup, digest: "sha256:" + "0".repeat(64) })})`);
        console.log("DIGEST ERRADO:", JSON.stringify(bad));
        const evil = await js(`window.api.updateDownload({ name: "x.exe", size: 1, url: "https://example.com/x.exe" })`);
        console.log("URL DE FORA:", JSON.stringify(evil));
        const inst = await js("window.api.updateInstall()");
        console.log("INSTALL (linux):", JSON.stringify(inst));
      }
    } catch (e) { console.log("PROBE ERROR", e && e.stack || e); }
    app.exit(0);
  });
});
require(process.env.PROBE_ASAR ? require("path").resolve(__dirname, "../release/win-unpacked/resources/app.asar/electron/main.js") : "../electron/main.js");
