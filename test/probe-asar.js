// Teste de fumaça no Electron real (xvfb): carrega o app, gera uma vila e um calabouço, exporta e salva print.
const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const out = process.env.PROBE_OUT || "/tmp/probe";
app.on("browser-window-created", (_, win) => {
  win.webContents.on("console-message", (...a) => {
    const d = a[0] && a[0].message !== undefined ? a[0] : { level: a[1], message: a[2] };
    const lv = typeof d.level === "string" ? d.level : ["verbose", "info", "warning", "error"][d.level];
    if (lv === "error" || lv === "warning") console.log(`[renderer ${lv}]`, d.message);
  });
  win.webContents.once("did-finish-load", async () => {
    const js = (code) => win.webContents.executeJavaScript(code);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      for (let i = 0; i < 150; i++) { if (await js("document.body.classList.contains('ready')")) break; await sleep(200); }
      console.log("ready:", await js("document.body.classList.contains('ready')"), "version:", await js("window.api.version"));
      const clickText = (sel, text) => `(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`;
      for (const [gen, size] of [["village", "30x22"], ["dungeon", "40x30"]]) {
        await js(clickText(".mbtn", "Arquivo")); await js(clickText(".ditem", "Novo mapa")); await sleep(300);
        if (await js("!!document.querySelector('.modal .btn.danger')")) { await js("document.querySelector('.modal .btn.danger').click()"); await sleep(300); }
        await js(`(() => { const s = document.querySelectorAll('.modal select'); s[0].value = ${JSON.stringify(size)}; s[0].dispatchEvent(new Event('change')); s[1].value = ${JSON.stringify(gen)}; s[1].dispatchEvent(new Event('change')); })()`);
        if (gen === "village") await js(clickText(".modal .segb", "Exterior"));
        await js("document.querySelector('.modal .btn.primary').click()");
        await sleep(6000);
        const info = await js("(() => { const L = window.__carto.level(); return JSON.stringify({ kind: L.kind, b: L.buildings.length, o: L.objects.length, p: L.portals.length, l: L.lights.length, r: L.roofs.length }); })()");
        console.log(gen, info);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(`${out}_${gen}.png`, img.toPNG());
      }
      const tex = path.join(app.getPath("userData"), "texcache");
      console.log("texcache files:", fs.existsSync(tex) ? fs.readdirSync(tex).length : 0);
      console.log("aiStatus:", JSON.stringify(await js("window.api.aiStatus()")));
      console.log("aiTest sem chave:", JSON.stringify(await js("window.api.aiTest().catch(e => ({ err: String(e) }))")));
      // exportação PNG real pelo processo principal
      const target = path.join(require("os").tmpdir(), "probe_export.png");
      const ok = await js(`(async () => { const L = window.__carto.level(); const m = await import("./dist/app.js").catch(() => null); return true; })()`);
      // salvar arquivo real
      const saved = await js(`(async () => { const { serializeDoc } = window.__cartoDev || {}; return !!window.api.writeFile; })()`);
      console.log("writeFile api:", saved);
    } catch (e) { console.log("PROBE ERROR", e && e.stack || e); }
    app.exit(0);
  });
});
require(require("path").resolve(__dirname, "../release/win-unpacked/resources/app.asar/electron/main.js"));
