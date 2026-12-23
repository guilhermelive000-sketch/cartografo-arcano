// Provedores de IA (processo principal: a chave nunca vai para a página).
const PROVIDERS = {
  anthropic: { name: "Claude", base: "https://api.anthropic.com/v1", defaultModel: "claude-sonnet-5-6" },
  gemini: { name: "Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", defaultModel: "gemini-3.8-flash" },
  openai: { name: "OpenAI", base: "https://api.openai.com/v1", defaultModel: "gpt-6.2-sol" },
  ollama: { name: "Ollama (local)", base: "http://localhost:11434/v1", defaultModel: "qwen3", noKey: true },
  custom: { name: "Compatível com OpenAI", base: "", defaultModel: "" },
};

function friendly(status, body, provider, model) {
  let msg = "";
  try { const j = typeof body === "string" ? JSON.parse(body) : body; msg = j?.error?.message || j?.message || j?.error || ""; if (typeof msg !== "string") msg = JSON.stringify(msg); } catch { msg = String(body || "").slice(0, 300); }
  const low = msg.toLowerCase();
  if (status === 401 || status === 403 || low.includes("api key") || low.includes("authentication") || low.includes("permission")) return "Chave de API inválida ou sem permissão. Confira em IA → Configurar IA.";
  if (low.includes("credit") || low.includes("balance") || low.includes("billing") || low.includes("quota") || low.includes("insufficient")) return "A conta da API está sem créditos ou sem cota. Adicione créditos no site do provedor (ou use o Gemini, que tem cota grátis).";
  if (status === 404 || low.includes("not_found") || (low.includes("model") && (low.includes("not found") || low.includes("does not exist")))) return `Modelo não encontrado: “${model}”. Em Configurar IA, clique em “Listar modelos” e escolha um disponível.`;
  if (status === 429) return "Limite de uso por minuto atingido. Espere um pouco e tente de novo.";
  if (status === 529 || status === 503 || low.includes("overloaded")) return "O serviço de IA está sobrecarregado agora. Tente de novo em alguns instantes.";
  return `Erro do provedor (${status}): ${msg || "sem detalhes"}`;
}

async function readSSE(res, onEvent, signal) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + 2);
      let ev = "message", data = "";
      for (const line of raw.split("\n")) {
        if (line.startsWith("event:")) ev = line.slice(6).trim();
        else if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (data) onEvent(ev, data);
    }
    if (signal?.aborted) break;
  }
}

async function anthropic(cfg, { system, messages, image, maxTokens }, progress, signal) {
  const msgs = messages.map((m, i) => {
    const last = i === messages.length - 1;
    if (last && m.role === "user" && image) return { role: "user", content: [{ type: "image", source: { type: "base64", media_type: image.media, data: image.data } }, { type: "text", text: m.content }] };
    return { role: m.role, content: String(m.content) };
  });
  const body = { model: cfg.model || PROVIDERS.anthropic.defaultModel, max_tokens: maxTokens || 16000, system, messages: msgs, stream: true };
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal,
    headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Object.assign(new Error(friendly(res.status, await res.text(), "anthropic", body.model)), { status: res.status });
  let text = "", thinking = 0, stop = null, usage = {}, err = null;
  await readSSE(res, (ev, data) => {
    let j; try { j = JSON.parse(data); } catch { return; }
    if (j.type === "content_block_delta") {
      if (j.delta?.type === "text_delta") { text += j.delta.text; progress({ chars: text.length, phase: "texto" }); }
      else if (j.delta?.type === "thinking_delta") { thinking += (j.delta.thinking || "").length; progress({ chars: text.length, thinking, phase: "pensando" }); }
    } else if (j.type === "message_delta") { stop = j.delta?.stop_reason || stop; usage = { ...usage, ...(j.usage || {}) }; }
    else if (j.type === "message_start") usage = { ...(j.message?.usage || {}) };
    else if (j.type === "error") err = j.error?.message || "erro";
  }, signal);
  if (err) throw new Error(friendly(500, { error: { message: err } }, "anthropic", body.model));
  return { text, stop, usage };
}

async function openaiCompat(cfg, { system, messages, image, maxTokens }, progress, signal) {
  const P = PROVIDERS[cfg.provider] || PROVIDERS.custom;
  const base = (cfg.baseUrl || P.base || "").replace(/\/+$/, "");
  if (!base) throw new Error("Informe o endereço da API em Configurar IA.");
  const msgs = [{ role: "system", content: system }, ...messages.map((m, i) => {
    const last = i === messages.length - 1;
    if (last && m.role === "user" && image) return { role: "user", content: [{ type: "text", text: m.content }, { type: "image_url", image_url: { url: `data:${image.media};base64,${image.data}` } }] };
    return { role: m.role, content: String(m.content) };
  })];
  const model = cfg.model || P.defaultModel;
  const make = (json) => {
    const b = { model, messages: msgs, stream: true };
    if (cfg.provider === "openai") b.max_completion_tokens = maxTokens || 16000; else b.max_tokens = maxTokens || 16000;
    if (json) b.response_format = { type: "json_object" };
    return b;
  };
  const headers = { "content-type": "application/json" };
  if (cfg.key) headers.authorization = `Bearer ${cfg.key}`;
  let res = await fetch(`${base}/chat/completions`, { method: "POST", headers, body: JSON.stringify(make(true)), signal });
  if (!res.ok) {
    const t = await res.text();
    if (res.status === 400 && /response_format|json/i.test(t)) res = await fetch(`${base}/chat/completions`, { method: "POST", headers, body: JSON.stringify(make(false)), signal });
    else throw Object.assign(new Error(friendly(res.status, t, cfg.provider, model)), { status: res.status });
    if (!res.ok) throw Object.assign(new Error(friendly(res.status, await res.text(), cfg.provider, model)), { status: res.status });
  }
  let text = "", stop = null, usage = {};
  await readSSE(res, (ev, data) => {
    if (data === "[DONE]") return;
    let j; try { j = JSON.parse(data); } catch { return; }
    const d = j.choices?.[0]?.delta;
    if (d?.content) { text += d.content; progress({ chars: text.length, phase: "texto" }); }
    else if (d?.reasoning_content || d?.reasoning) progress({ chars: text.length, phase: "pensando" });
    if (j.choices?.[0]?.finish_reason) stop = j.choices[0].finish_reason;
    if (j.usage) usage = j.usage;
  }, signal);
  return { text, stop, usage };
}

async function request(cfg, args, progress = () => {}) {
  const P = PROVIDERS[cfg.provider];
  if (!P) throw new Error("Provedor de IA não configurado.");
  if (!P.noKey && cfg.provider !== "custom" && !cfg.key) throw new Error("Falta a chave de API. Abra IA → Configurar IA.");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8 * 60 * 1000);
  try {
    return cfg.provider === "anthropic" ? await anthropic(cfg, args, progress, ctrl.signal) : await openaiCompat(cfg, args, progress, ctrl.signal);
  } catch (e) {
    if (e.name === "AbortError") throw new Error("A IA demorou demais para responder (mais de 8 minutos). Tente um pedido menor.");
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(String(e.message))) throw new Error(cfg.provider === "ollama" ? "Não consegui falar com o Ollama. Ele está aberto neste PC?" : "Sem conexão com o serviço de IA. Verifique a internet.");
    throw e;
  } finally { clearTimeout(timer); }
}

async function listModels(cfg) {
  const P = PROVIDERS[cfg.provider];
  if (cfg.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/models?limit=100", { headers: { "x-api-key": cfg.key || "", "anthropic-version": "2023-06-01" } });
    if (!res.ok) throw new Error(friendly(res.status, await res.text(), "anthropic", ""));
    const j = await res.json();
    return (j.data || []).map((m) => m.id);
  }
  const base = (cfg.baseUrl || P?.base || "").replace(/\/+$/, "");
  const headers = cfg.key ? { authorization: `Bearer ${cfg.key}` } : {};
  const res = await fetch(`${base}/models`, { headers });
  if (!res.ok) throw new Error(friendly(res.status, await res.text(), cfg.provider, ""));
  const j = await res.json();
  return (j.data || j.models || []).map((m) => String(m.id || m.name || "").replace(/^models\//, "")).filter(Boolean).sort();
}

module.exports = { PROVIDERS, request, listModels };
