// Conversa com a IA (via processo principal) e aplica as operações.
import { store, level } from "../core/store.js";
import { systemPrompt, mapSummary, parseAIResponse } from "./prompts.js";
import { Executor } from "./executor.js";
import { renderFull } from "../export/image.js";

export async function aiStatus() {
  try { return await window.api.aiStatus(); } catch { return { configured: false }; }
}

// Imagem pequena do mapa para a IA "ver" (JPEG ~1024px)
export async function mapSnapshot() {
  const doc = store.doc, L = level();
  const ppc = Math.max(8, Math.min(40, Math.floor(1024 / Math.max(doc.width, doc.height))));
  const cv = await renderFull(doc, L, ppc, { lighting: false, roofs: store.view.roofs, grid: true, labels: true });
  const blob = await cv.convertToBlob({ type: "image/jpeg", quality: 0.8 });
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { media: "image/jpeg", data: btoa(s) };
}

let statusFn = null;
async function call(system, messages, { image = null, maxTokens = 16000, onStatus = null } = {}) {
  const off = window.api.onAIProgress?.((p) => {
    if (!onStatus) return;
    if (p.phase === "pensando" && !p.chars) onStatus("Pensando… (raciocinando sobre o mapa)");
    else onStatus(`Recebendo o plano do mapa… ${Math.round((p.chars || 0) / 100) / 10} mil caracteres`);
  });
  try {
    const res = await window.api.aiRequest({ system, messages, image, maxTokens });
    if (res?.error) { const e = new Error(res.error); e.code = res.code; throw e; }
    return res;
  } finally { off?.(); }
}

// Gera um mapa novo a partir da descrição
export async function generateMap({ prompt, width, height, kind, onStatus = () => {} }) {
  onStatus("Pensando no mapa…");
  const user = `Crie um mapa de RPG com estas características:\n${prompt}\n\nTamanho: ${width} x ${height} células. Tipo sugerido: ${kind}. Responda só com o JSON.`;
  const system = systemPrompt("generate");
  const res = await call(system, [{ role: "user", content: user }], { maxTokens: 32000, onStatus });
  let parsed = parseAIResponse(res.text);
  if (!parsed.ops.length) {
    onStatus("A resposta veio fora do formato, pedindo de novo…");
    const res2 = await call(system, [{ role: "user", content: user }, { role: "assistant", content: String(res.text).slice(0, 4000) }, { role: "user", content: "Sua resposta não era um JSON válido com operações. Responda SOMENTE com o objeto JSON {\"message\":...,\"ops\":[...]}." }], { maxTokens: 32000, onStatus });
    parsed = parseAIResponse(res2.text);
  }
  if (!parsed.ops.some((o) => o.op === "map")) parsed.ops.unshift({ op: "map", width, height, kind });
  for (const o of parsed.ops) if (o.op === "map") { o.width = o.width || width; o.height = o.height || height; }
  onStatus(`Construindo ${parsed.ops.length} operações…`);
  const ex = new Executor();
  const r = ex.run(parsed.ops, "IA: gerar mapa");
  return { message: parsed.message, applied: r.applied, warnings: r.warnings, partial: parsed.partial, usage: res.usage };
}

// Assistente: edita o mapa atual em conversa
export async function assist({ prompt, history = [], withImage = false, onStatus = () => {} }) {
  onStatus(withImage ? "Olhando o mapa…" : "Pensando…");
  const image = withImage ? await mapSnapshot().catch(() => null) : null;
  const user = `Estado atual do mapa:\n${mapSummary()}\n\nPedido do usuário: ${prompt}`;
  const msgs = [...history.slice(-8), { role: "user", content: user }];
  const res = await call(systemPrompt("assist"), msgs, { image, maxTokens: 16000, onStatus });
  const parsed = parseAIResponse(res.text);
  let r = { applied: 0, warnings: [] };
  if (parsed.ops.length) {
    onStatus(`Aplicando ${parsed.ops.length} alterações…`);
    r = new Executor().run(parsed.ops.filter((o) => o.op !== "map"), "IA: " + prompt.slice(0, 40));
  }
  return { message: parsed.message || (parsed.ops.length ? "Pronto." : String(res.text || "").slice(0, 500)), applied: r.applied, warnings: r.warnings, partial: parsed.partial, raw: res.text, usage: res.usage };
}
