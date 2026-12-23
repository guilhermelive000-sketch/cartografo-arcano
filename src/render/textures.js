// Gerenciador de texturas: resolução por zoom, fila em workers, cache em memória e em disco.
import { TEX, GEN_VERSION } from "../texgen/index.js";

export const RES_LEVELS = [16, 32, 64, 128, 256];
const mem = new Map(); // key -> {img, res, w, h, bytes, last}
const pending = new Map(); // key -> Promise
const listeners = new Set();
let workers = [];
let rr = 0;
let maxRes = 256;
let editorMaxRes = 128;
let memBytes = 0;
const MEM_LIMIT = 600 * 1024 * 1024;

export function setEditorMaxRes(r) { editorMaxRes = r; }
export function onTexturesChanged(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emitChanged(id) { for (const fn of listeners) fn(id); }

export function pickRes(scale, forExport = false) {
  const cap = forExport ? maxRes : editorMaxRes;
  for (const r of RES_LEVELS) if (r >= scale * 0.9) return Math.min(r, cap);
  return cap;
}

function makeWorkers() {
  if (workers.length) return;
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  const url = new URL("./texture-worker.js", import.meta.url);
  for (let i = 0; i < n; i++) {
    try { workers.push(new Worker(url, { type: "module" })); } catch (e) { console.warn("worker de textura falhou", e); }
  }
  for (const w of workers) {
    w.onmessage = (ev) => {
      const job = jobs.get(ev.data.key);
      if (!job) return;
      jobs.delete(ev.data.key);
      if (ev.data.ok) job.resolve(ev.data); else job.reject(new Error(ev.data.error));
    };
  }
}
const jobs = new Map();

function runInWorker(id, res, key) {
  makeWorkers();
  if (!workers.length) {
    return import("../texgen/index.js").then(({ generateTexture }) => {
      const img = generateTexture(id, res);
      return { w: img.width, h: img.height, data: img.data, png: null };
    });
  }
  return new Promise((resolve, reject) => {
    jobs.set(key, { resolve, reject });
    const w = workers[rr++ % workers.length];
    w.postMessage({ id, res, key, wantPng: res >= 64 && !!window.api?.cacheWrite });
  });
}

async function loadTex(id, res) {
  const key = `${id}@${res}`;
  if (mem.has(key)) return mem.get(key);
  if (pending.has(key)) return pending.get(key);
  const p = (async () => {
    const diskKey = `${id}@${res}v${GEN_VERSION}`;
    let bmp = null;
    try {
      if (res >= 64 && window.api?.cacheRead) {
        const buf = await window.api.cacheRead(diskKey);
        if (buf) bmp = await createImageBitmap(new Blob([buf], { type: "image/png" }));
      }
    } catch { bmp = null; }
    if (!bmp) {
      const out = await runInWorker(id, res, key);
      const imgData = new ImageData(new Uint8ClampedArray(out.data.buffer || out.data), out.w, out.h);
      bmp = await createImageBitmap(imgData);
      if (out.png && window.api?.cacheWrite) window.api.cacheWrite(diskKey, out.png).catch(() => {});
    }
    const entry = { img: bmp, res, w: bmp.width, h: bmp.height, bytes: bmp.width * bmp.height * 4, last: performance.now() };
    mem.set(key, entry);
    memBytes += entry.bytes;
    pending.delete(key);
    trimMem();
    emitChanged(id);
    return entry;
  })();
  pending.set(key, p);
  p.catch((e) => { pending.delete(key); console.error("[textura]", id, res, e); });
  return p;
}

function trimMem() {
  if (memBytes <= MEM_LIMIT) return;
  const entries = [...mem.entries()].sort((a, b) => a[1].last - b[1].last);
  for (const [k, e] of entries) {
    if (memBytes <= MEM_LIMIT * 0.8) break;
    if (e.res <= 32) continue;
    mem.delete(k); memBytes -= e.bytes;
    try { e.img.close?.(); } catch {}
  }
}

// Devolve a melhor textura disponível agora (pode ser de resolução menor) e pede a ideal.
export function getTex(id, scale, forExport = false) {
  if (!TEX[id]) return null;
  const want = pickRes(scale, forExport);
  const key = `${id}@${want}`;
  const hit = mem.get(key);
  if (hit) { hit.last = performance.now(); return hit; }
  loadTex(id, want);
  // fallback: qualquer resolução já carregada (maior primeiro)
  for (let i = RES_LEVELS.length - 1; i >= 0; i--) {
    const e = mem.get(`${id}@${RES_LEVELS[i]}`);
    if (e) return e;
  }
  if (want > 32) loadTex(id, 32);
  return null;
}

export function texReady(id, scale, forExport = false) {
  return mem.has(`${id}@${pickRes(scale, forExport)}`);
}

export async function ensureTextures(ids, scale, forExport = false) {
  const res = pickRes(scale, forExport);
  await Promise.all([...new Set(ids)].filter((id) => TEX[id]).map((id) => loadTex(id, res)));
}

export function preloadLow(ids) { for (const id of ids) if (TEX[id]) loadTex(id, 32); }

// Padrão de preenchimento ancorado no mundo (o contexto deve estar em unidades de célula)
export function patternFor(ctx, id, scale, forExport = false, rotate = 0) {
  const t = getTex(id, scale, forExport);
  if (!t) return TEX[id]?.color || "#777";
  const pat = ctx.createPattern(t.img, "repeat");
  const k = 1 / t.res;
  let m = new DOMMatrix([k, 0, 0, k, 0, 0]);
  if (rotate) m = new DOMMatrix().rotate(rotate).multiply(m);
  pat.setTransform(m);
  return pat;
}

export function texColor(id) { return TEX[id]?.color || "#777"; }
