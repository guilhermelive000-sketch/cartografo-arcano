// Atualização automática pelas releases do GitHub.
// Consulta a última release, baixa o instalador (conferindo tamanho e SHA-256)
// e roda o instalador no modo /UPDATE: ele instala por cima e reabre o app.
const { app, net } = require("electron");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { spawn } = require("child_process");

const REPO = "guilhermelive000-sketch/cartografo-arcano";
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const PAGE = `https://github.com/${REPO}/releases/latest`;
const DL_PREFIX = `https://github.com/${REPO}/releases/download/`;
const UA = "Cartografo-Arcano-Atualizador";
const DIR = () => path.join(os.tmpdir(), "cartografo-arcano-update");

const parse = (v) => String(v || "").trim().replace(/^v/i, "").split("-")[0].split(".").map((n) => parseInt(n, 10) || 0);
function compare(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d); }
  return 0;
}

const PKG_VERSION = (() => { try { return require("../package.json").version; } catch { return app.getVersion(); } })();
const currentVersion = () => process.env.CARTO_FAKE_VERSION || PKG_VERSION;
const isPortable = () => !!process.env.PORTABLE_EXECUTABLE_FILE;

async function check() {
  let r;
  try { r = await net.fetch(API, { headers: { "User-Agent": UA, Accept: "application/vnd.github+json" }, cache: "no-store" }); }
  catch { throw new Error("Sem conexão com o GitHub. Verifique a internet e tente de novo."); }
  const current = currentVersion();
  if (r.status === 404) return { current, latest: null, newer: false, page: PAGE };
  if (r.status === 403 || r.status === 429) throw new Error("O GitHub limitou as consultas por agora. Tente de novo mais tarde.");
  if (!r.ok) throw new Error(`O GitHub respondeu com erro ${r.status}.`);
  const j = await r.json();
  const pick = (re) => {
    const a = (j.assets || []).find((x) => re.test(x.name || ""));
    return a ? { name: a.name, size: a.size || 0, url: a.browser_download_url, digest: a.digest || null } : null;
  };
  const latest = String(j.tag_name || "").replace(/^v/i, "");
  return {
    current,
    latest,
    newer: !!latest && compare(latest, current) > 0,
    notes: String(j.body || "").slice(0, 8000),
    date: j.published_at || null,
    page: j.html_url || PAGE,
    setup: pick(/setup.*\.exe$/i),
    portable: pick(/port[aá]til.*\.exe$/i),
    isPortable: isPortable(),
    canInstall: process.platform === "win32" && !isPortable(),
  };
}

let downloaded = null;

async function download(asset, onProgress) {
  if (!asset || typeof asset.url !== "string" || !asset.url.startsWith(DL_PREFIX) || !/\.exe$/i.test(asset.name || "")) throw new Error("Endereço de download inválido.");
  fs.mkdirSync(DIR(), { recursive: true });
  const file = path.join(DIR(), String(asset.name).replace(/[^\w.\-]+/g, "_"));
  const part = file + ".part";
  let r;
  try { r = await net.fetch(asset.url, { headers: { "User-Agent": UA }, cache: "no-store" }); }
  catch { throw new Error("Sem conexão para baixar a atualização."); }
  if (!r.ok || !r.body) throw new Error(`Falha no download (erro ${r.status}).`);
  const total = Number(r.headers.get("content-length")) || asset.size || 0;
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(part);
  let got = 0, last = 0;
  try {
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      hash.update(buf);
      got += buf.length;
      if (!out.write(buf)) await new Promise((res) => out.once("drain", res));
      const now = Date.now();
      if (onProgress && now - last > 120) { last = now; onProgress(total ? got / total : 0, got, total); }
    }
    await new Promise((res, rej) => out.end((err) => (err ? rej(err) : res())));
  } catch (e) {
    out.destroy();
    try { fs.unlinkSync(part); } catch {}
    throw new Error("O download foi interrompido. Tente de novo.");
  }
  const sha = hash.digest("hex");
  const bad = (msg) => { try { fs.unlinkSync(part); } catch {} return new Error(msg); };
  if (asset.size && got !== asset.size) throw bad("O download veio incompleto. Tente de novo.");
  if (asset.digest && /^sha256:/i.test(asset.digest) && asset.digest.slice(7).toLowerCase() !== sha) throw bad("O arquivo baixado não confere com o publicado (SHA-256 diferente). Tente de novo.");
  try { fs.unlinkSync(file); } catch {}
  fs.renameSync(part, file);
  downloaded = file;
  onProgress?.(1, got, total);
  return { file, size: got, sha256: sha };
}

function install() {
  if (!downloaded || !fs.existsSync(downloaded)) throw new Error("Nenhuma atualização baixada.");
  if (process.platform !== "win32") throw new Error("A instalação automática só funciona no Windows.");
  const child = spawn(downloaded, ["/UPDATE"], { detached: true, stdio: "ignore" });
  child.unref();
}

// limpa instaladores antigos (de atualizações já feitas)
function cleanup() {
  try {
    for (const f of fs.readdirSync(DIR())) {
      const full = path.join(DIR(), f);
      if (Date.now() - fs.statSync(full).mtimeMs > 60 * 60 * 1000) fs.unlinkSync(full);
    }
  } catch {}
}

module.exports = { check, download, install, cleanup, compare, PAGE, REPO };
