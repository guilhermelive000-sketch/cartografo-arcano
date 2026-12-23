// Painel do Assistente de IA (conversa que edita o mapa).
import { h, button, icon, toast, checkbox } from "./dom.js";
import { store } from "../core/store.js";
import { assist } from "../ai/client.js";
import { aiSettingsDialog, aiGenerateDialog } from "./dialogs.js";

const QUICK = [
  ["Decorar a sala selecionada", "Decore a sala selecionada de forma coerente com o nome/uso dela (mobília, detalhes, iluminação)."],
  ["Iluminar o mapa", "Adicione iluminação atmosférica coerente: tochas nas paredes dos corredores, velas/candelabros nas salas importantes, luz da lareira etc."],
  ["Mais sombrio e abandonado", "Deixe o mapa mais sombrio e abandonado: teias, rachaduras, escombros, ossos, menos luz."],
  ["Armadilhas e segredos", "Adicione 2 ou 3 armadilhas e uma porta secreta em lugares que façam sentido, com notas do mestre explicando cada uma."],
  ["Notas do mestre", "Crie notas do mestre para as salas principais: texto curto para ler aos jogadores e segredos para o mestre."],
  ["Nomear as salas", "Dê nomes evocativos às salas e escreva os nomes no mapa com textos discretos."],
  ["O que melhorar?", "Analise o mapa e sugira (sem alterar) 5 melhorias concretas."],
];

export function createAIPanel() {
  const log = h("div", { class: "chatlog" });
  const input = h("textarea", { rows: 3, placeholder: "Peça mudanças no mapa… ex.: “coloque um altar com velas na sala do fundo” (Enter envia, Shift+Enter quebra linha)" });
  const status = h("div", { class: "aistatus" });
  const history = [];
  let busy = false;
  let vision = true;
  const configBox = h("div", { class: "aiconfig" });

  const add = (role, text, extra = {}) => {
    const b = h("div", { class: "msg " + role });
    b.append(h("div", { class: "who" }, role === "user" ? "Você" : "✦ IA"), h("div", { class: "txt" }, text));
    if (extra.applied) b.append(h("div", { class: "meta" }, `${extra.applied} alteraç${extra.applied === 1 ? "ão" : "ões"} no mapa`, extra.undo ? h("button", { class: "link", onclick: () => { store.history.undo(); b.classList.add("undone"); } }, "desfazer") : null));
    if (extra.warnings?.length) b.append(h("details", { class: "warns" }, h("summary", {}, `${extra.warnings.length} aviso(s)`), h("ul", {}, extra.warnings.slice(0, 20).map((w) => h("li", {}, w)))));
    log.append(b);
    log.scrollTop = log.scrollHeight;
  };

  const send = async (text) => {
    text = (text ?? input.value).trim();
    if (!text || busy) return;
    const st = await window.api.aiStatus();
    if (!st.configured) { renderConfig(); toast("Configure a IA primeiro (provedor e chave).", "warn"); return; }
    busy = true;
    input.value = "";
    add("user", text);
    const t0 = Date.now();
    const tick = setInterval(() => (status.dataset.t = Math.round((Date.now() - t0) / 1000) + "s"), 1000);
    status.classList.add("on");
    status.textContent = "Pensando…";
    try {
      const r = await assist({ prompt: text, history, withImage: vision && st.vision !== false, onStatus: (s) => (status.textContent = s) });
      history.push({ role: "user", content: text }, { role: "assistant", content: JSON.stringify({ message: r.message, ops_aplicadas: r.applied }) });
      add("assistant", r.message, { applied: r.applied, warnings: r.warnings, undo: r.applied > 0 });
    } catch (e) {
      add("assistant", "⚠ " + e.message);
    } finally {
      clearInterval(tick);
      status.classList.remove("on");
      status.textContent = "";
      busy = false;
    }
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
  store.on("ai-ask", ({ prompt, auto }) => { store.emit("show-ai"); if (auto) send(prompt); else { input.value = prompt; input.focus(); } });
  store.on("ai-log", ({ role, text, applied, warnings }) => add(role, text, { applied, warnings, undo: applied > 0 }));
  store.on("focus-ai", () => setTimeout(() => input.focus(), 50));

  async function renderConfig() {
    const st = await window.api.aiStatus();
    configBox.innerHTML = "";
    if (!st.configured) configBox.append(h("div", { class: "aiwarn" }, h("p", {}, "A IA ainda não está configurada."), button("Configurar IA", aiSettingsDialog, { kind: "primary ai", small: true })));
    else configBox.append(h("div", { class: "aimodel" }, icon("sparkle", 14), h("span", {}, `${st.providerName} · ${st.model}`), h("button", { class: "link", onclick: aiSettingsDialog }, "trocar")));
  }
  store.on("ai-config", renderConfig);
  renderConfig();

  const quick = h("div", { class: "chips" }, QUICK.map(([l, p]) => h("button", { class: "chip", onclick: () => send(p) }, l)));
  add("assistant", "Olá! Eu desenho e edito o mapa junto com você. Peça em português o que quiser: criar salas, decorar, iluminar, espalhar árvores, escrever notas do mestre… Tudo que eu fizer pode ser desfeito com Ctrl+Z.");
  const visionChk = checkbox({ label: "Mostrar o mapa para a IA (imagem)", checked: vision, onChange: (v) => (vision = v) });
  return h("div", { class: "aipanel" },
    configBox,
    button("✦ Gerar mapa novo com IA…", aiGenerateDialog, { kind: "ai wide" }),
    log, status, quick,
    h("div", { class: "composer" }, input, h("div", { class: "row" }, visionChk, button("Enviar", () => send(), { kind: "primary ai", small: true, icon: "send" }))),
  );
}
