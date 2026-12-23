// Janelas: novo mapa, propriedades, exportação, IA, atalhos, sobre.
import { h, modal, field, select, checkbox, slider, segmented, button, toast, colorInput, confirmDialog, icon } from "./dom.js";
import { store, level } from "../core/store.js";
import { createDoc, MAP_KINDS, resizeDocMasks } from "../core/doc.js";
import { pushCustom, setDocProp } from "../core/ops.js";
import { newDoc, confirmDiscard, loadDoc } from "../io/files.js";
import { exportFeasibility, renderFull, encodeCanvas, exportHugePNG } from "../export/image.js";
import { buildUVTT } from "../export/uvtt.js";
import { Executor } from "../ai/executor.js";
import { generateMap } from "../ai/client.js";
import { RNG } from "../core/rng.js";

const SIZES = [
  { value: "20x15", label: "Pequeno — 20 × 15" },
  { value: "30x22", label: "Médio — 30 × 22" },
  { value: "40x30", label: "Grande — 40 × 30" },
  { value: "60x40", label: "Enorme — 60 × 40" },
  { value: "custom", label: "Personalizado…" },
];

function sizeFields(state) {
  const w = h("input", { type: "number", min: 4, max: 200, value: state.w });
  const hh = h("input", { type: "number", min: 4, max: 200, value: state.h });
  w.addEventListener("input", () => (state.w = +w.value));
  hh.addEventListener("input", () => (state.h = +hh.value));
  const custom = h("div", { class: "row2" }, field("Largura (células)", w), field("Altura (células)", hh));
  const sel = select({ label: "Tamanho", options: SIZES, value: `${state.w}x${state.h}`, onChange: (v) => { if (v === "custom") { custom.style.display = ""; return; } const [a, b] = v.split("x").map(Number); state.w = a; state.h = b; w.value = a; hh.value = b; custom.style.display = "none"; } });
  if (SIZES.some((s) => s.value === `${state.w}x${state.h}`)) custom.style.display = "none";
  return h("div", {}, sel, custom);
}

export async function newMapDialog() {
  if (!(await confirmDiscard())) return;
  const st = { name: "Novo mapa", w: 30, h: 22, kind: "masmorra", gen: "none" };
  const name = h("input", { type: "text", value: st.name });
  name.addEventListener("input", () => (st.name = name.value));
  const kinds = segmented({ options: Object.entries(MAP_KINDS).map(([value, k]) => ({ value, label: k.name })), value: st.kind, onChange: (v) => (st.kind = v) });
  const gen = select({ label: "Começar com", options: [{ value: "none", label: "Mapa vazio" }, { value: "dungeon", label: "Masmorra aleatória (gerador)" }, { value: "cave", label: "Caverna aleatória (gerador)" }, { value: "forest", label: "Floresta (gerador)" }, { value: "village", label: "Vila (gerador)" }], value: "none", onChange: (v) => (st.gen = v) });
  const res = await modal({
    title: "Novo mapa", width: 520,
    body: h("div", { class: "form" }, field("Nome do mapa", name), field("Tipo", kinds), sizeFields(st), gen, h("p", { class: "hint" }, "Dica: 1 célula = 1,5 m (5 pés). Para gerar com descrição, use ✦ Gerar com IA.")),
    buttons: [{ label: "Cancelar", value: null }, { label: "Criar mapa", kind: "primary", value: "ok" }],
  }).done;
  if (res !== "ok") return;
  const kind = st.gen === "cave" ? "caverna" : st.gen === "forest" || st.gen === "village" ? "exterior" : st.kind;
  newDoc({ name: st.name || "Novo mapa", width: st.w, height: st.h, kind });
  if (st.gen !== "none") {
    const ex = new Executor({ seed: Date.now() & 0xffffff });
    ex.run([{ op: "generate", kind: st.gen }], "Gerar mapa");
    store.history.clear();
    store.viewport.invalidateAll();
  }
}

export async function mapSettingsDialog() {
  const doc = store.doc;
  const st = { name: doc.name, w: doc.width, h: doc.height, anchor: "tl" };
  const name = h("input", { type: "text", value: st.name });
  name.addEventListener("input", () => (st.name = name.value));
  const g = { ...doc.grid };
  const anchor = select({ label: "Ao redimensionar, manter o conteúdo ancorado em", options: [{ value: "tl", label: "Canto superior esquerdo" }, { value: "c", label: "Centro" }], value: "tl", onChange: (v) => (st.anchor = v) });
  const res = await modal({
    title: "Propriedades do mapa", width: 540,
    body: h("div", { class: "form" },
      field("Nome", name),
      sizeFields(st), anchor,
      h("div", { class: "ptitle" }, "Grade"),
      checkbox({ label: "Mostrar grade", checked: g.show !== false, onChange: (v) => (g.show = v) }),
      select({ label: "Estilo da grade", options: [{ value: "solid", label: "Linha contínua" }, { value: "dashed", label: "Tracejada" }, { value: "dots", label: "Pontos" }], value: g.style, onChange: (v) => (g.style = v) }),
      colorInput({ label: "Cor da grade", value: g.color, onChange: (v) => (g.color = v) }),
      slider({ label: "Opacidade da grade", min: 0.05, max: 1, step: 0.05, value: g.opacity, format: (v) => Math.round(v * 100) + "%", onInput: (v) => (g.opacity = v) }),
    ),
    buttons: [{ label: "Cancelar", value: null }, { label: "Aplicar", kind: "primary", value: "ok" }],
  }).done;
  if (res !== "ok") return;
  store.history.begin("Propriedades do mapa");
  if (st.name !== doc.name) setDocProp(["name"], st.name);
  setDocProp(["grid"], g);
  if (st.w !== doc.width || st.h !== doc.height) resizeMap(Math.max(4, Math.min(200, st.w)), Math.max(4, Math.min(200, st.h)), st.anchor);
  store.history.commit();
  store.viewport.invalidateAll();
  store.emit("doc-loaded", doc);
}

function resizeMap(w, hgt, anchor) {
  const doc = store.doc;
  const ow = doc.width, oh = doc.height;
  const ox = anchor === "c" ? Math.round((w - ow) / 2) : 0, oy = anchor === "c" ? Math.round((hgt - oh) / 2) : 0;
  const snapshot = JSON.stringify(doc.levels.map((L) => ({ buildings: L.buildings, walls: L.walls, portals: L.portals, patterns: L.patterns, paths: L.paths, objects: L.objects, lights: L.lights, roofs: L.roofs, labels: L.labels, notes: L.notes, rooms: L.rooms })));
  const masksBefore = doc.levels.map((L) => ({ t: L.terrain.layers.map((x) => x.mask), d: L.cave.dug, o: L.cave.open, w: L.water.mask }));
  let masksAfter = null, after = null;
  pushCustom({
    label: "Redimensionar mapa",
    redo: () => {
      if (!masksAfter) {
        resizeDocMasks(doc, w, hgt, ox, oy);
        masksAfter = doc.levels.map((L) => ({ t: L.terrain.layers.map((x) => x.mask), d: L.cave.dug, o: L.cave.open, w: L.water.mask }));
        const mv = (p) => [p[0] + ox, p[1] + oy];
        for (const L of doc.levels) {
          L.buildings.forEach((b) => (b.poly = b.poly.map((pl) => pl.map((r) => r.map(mv)))));
          L.patterns.forEach((b) => (b.poly = b.poly.map((pl) => pl.map((r) => r.map(mv)))));
          L.walls.forEach((x) => (x.points = x.points.map(mv)));
          L.paths.forEach((x) => (x.points = x.points.map(mv)));
          for (const c of ["portals", "objects", "lights", "roofs", "labels", "notes"]) L[c].forEach((e) => { e.x += ox; e.y += oy; });
          L.rooms.forEach((r) => { if (r.rect) { r.rect[0] += ox; r.rect[1] += oy; } });
        }
        after = JSON.stringify(doc.levels.map((L) => ({ buildings: L.buildings, walls: L.walls, portals: L.portals, patterns: L.patterns, paths: L.paths, objects: L.objects, lights: L.lights, roofs: L.roofs, labels: L.labels, notes: L.notes, rooms: L.rooms })));
      } else {
        apply(after, masksAfter);
      }
      doc.width = w; doc.height = hgt;
    },
    undo: () => { apply(snapshot, masksBefore); doc.width = ow; doc.height = oh; },
  });
  function apply(json, masks) {
    const data = JSON.parse(json);
    doc.levels.forEach((L, i) => { Object.assign(L, data[i]); L.terrain.layers.forEach((x, j) => (x.mask = masks[i].t[j] ?? null)); L.cave.dug = masks[i].d; L.cave.open = masks[i].o; L.water.mask = masks[i].w; });
  }
}

// ================= EXPORTAR =================
export async function exportDialog() {
  const doc = store.doc;
  const st = { format: "png", ppc: 100, grid: false, lighting: true, roofs: true, labels: true, level: store.levelIndex, quality: 0.9 };
  const info = h("div", { class: "exportinfo" });
  const refresh = () => {
    const f = exportFeasibility(doc, st.ppc);
    const mb = (f.pixels * (st.format === "png" ? 1.6 : 0.35)) / 1048576;
    info.innerHTML = "";
    info.append(h("b", {}, `${f.W} × ${f.H} px`), ` · ${(f.pixels / 1e6).toFixed(1).replace(".", ",")} megapixels · ~${Math.max(1, Math.round(mb))} MB`);
    if (!f.single && st.format !== "png" && st.format !== "uvtt") info.append(h("div", { class: "warn" }, "Grande demais para JPG/WebP — use PNG ou diminua os pixels por célula."));
    if (!f.single && st.format === "uvtt") info.append(h("div", { class: "warn" }, "Grande demais para o Foundry. Use até 150 px por célula."));
    if (st.format === "uvtt") info.append(h("div", { class: "hint" }, "No Foundry: instale o módulo “Universal Battlemap Importer” e importe este arquivo — paredes, portas e luzes vêm prontas."));
  };
  const ppcSel = segmented({ options: [{ value: 70, label: "70" }, { value: 100, label: "100 (Foundry)" }, { value: 140, label: "140" }, { value: 200, label: "200" }, { value: 256, label: "256 (Dungeondraft)" }, { value: 300, label: "300 (impressão)" }], value: st.ppc, small: true, onChange: (v) => { st.ppc = +v; refresh(); } });
  const cbGrid = checkbox({ label: "Incluir grade", checked: st.grid, onChange: (v) => (st.grid = v) });
  const cbLight = checkbox({ label: "Incluir iluminação", checked: st.lighting, onChange: (v) => (st.lighting = v) });
  const cbRoof = checkbox({ label: "Incluir telhados", checked: st.roofs, onChange: (v) => (st.roofs = v) });
  const cbLab = checkbox({ label: "Incluir textos", checked: st.labels, onChange: (v) => (st.labels = v) });
  const fmt = segmented({ options: [{ value: "png", label: "PNG" }, { value: "jpg", label: "JPG" }, { value: "webp", label: "WebP" }, { value: "uvtt", label: "Foundry / VTT (.dd2vtt)" }], value: st.format, onChange: (v) => {
    const was = st.format; st.format = v;
    if (v === "uvtt") { if (st.ppc > 150) { st.ppc = 100; ppcSel.set(100); } st.lighting = false; st.roofs = false; st.grid = false; cbLight.set(false); cbRoof.set(false); cbGrid.set(false); }
    else if (was === "uvtt") { st.lighting = true; st.roofs = true; cbLight.set(true); cbRoof.set(true); }
    refresh();
  } });
  const lv = doc.levels.length > 1 ? select({ label: "Andar", options: doc.levels.map((L, i) => ({ value: i, label: L.name })), value: st.level, onChange: (v) => (st.level = +v) }) : null;
  refresh();
  const res = await modal({
    title: "Exportar mapa", width: 600,
    body: h("div", { class: "form" },
      field("Formato", fmt), field("Pixels por célula", ppcSel), lv,
      h("div", { class: "row2" },
        cbGrid, cbLight, cbRoof, cbLab,
      ),
      h("p", { class: "hint" }, "Para o Foundry, exporte sem grade (o Foundry desenha a dele), sem iluminação (o Foundry calcula a luz em tempo real com as luzes exportadas) e sem telhados (para os jogadores verem o interior). Ao escolher o formato Foundry isso já é ajustado."),
      info,
    ),
    buttons: [{ label: "Cancelar", value: null }, { label: "Exportar…", kind: "primary", value: "ok" }],
  }).done;
  if (res !== "ok") return;
  await runExport(st);
}

export async function runExport(st) {
  const doc = store.doc, L = doc.levels[st.level ?? store.levelIndex];
  const f = exportFeasibility(doc, st.ppc);
  const ext = st.format === "uvtt" ? "dd2vtt" : st.format;
  const base = (doc.name || "mapa").replace(/[\\/:*?"<>|]+/g, "_") + (doc.levels.length > 1 ? ` - ${L.name}` : "");
  const target = await window.api.chooseSavePath({ defaultName: `${base}.${ext}`, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (!target) return;
  const bar = h("div", { class: "progress" }, h("div", { class: "bar" }));
  const txt = h("div", { class: "hint" }, "Começando…");
  const m = modal({ title: "Exportando…", body: h("div", {}, bar, txt), width: 420 });
  const prog = (p, t) => { bar.firstChild.style.width = Math.round(p * 100) + "%"; if (t) txt.textContent = t; };
  const flags = { grid: st.grid, lighting: st.lighting, roofs: st.roofs, labels: st.labels, gridStyle: doc.grid };
  try {
    if (st.format === "png" && !f.single) {
      await exportHugePNG(doc, L, st.ppc, flags, target, prog);
    } else {
      if (!f.single) throw new Error("Imagem grande demais para este formato. Diminua os pixels por célula.");
      const canvas = await renderFull(doc, L, st.ppc, flags, prog);
      prog(0.93, "Codificando arquivo…");
      if (st.format === "uvtt") {
        const img = await encodeCanvas(canvas, "png");
        const json = buildUVTT(doc, L, st.ppc, img, { lighting: st.lighting });
        await window.api.writeFile(target, json);
      } else {
        const bytes = await encodeCanvas(canvas, st.format, st.quality);
        await window.api.writeFile(target, bytes);
      }
    }
    prog(1, "Pronto!");
    m.close();
    toast(`Exportado: ${target.split(/[\\/]/).pop()}`, "ok", 4000);
    window.api.showInFolder?.(target);
  } catch (e) {
    console.error(e);
    m.close();
    toast("Falha na exportação: " + e.message, "error", 8000);
  }
}

// ================= IA: configurações =================
const PROVIDERS = {
  anthropic: { name: "Claude (Anthropic) — recomendado", models: ["claude-sonnet-5-6", "claude-opus-5-6", "claude-haiku-5-5", "claude-sonnet-5-5"], keyUrl: "https://console.anthropic.com/settings/keys", keyHint: "Crie a chave em console.anthropic.com → API Keys. Cobrança por uso (um mapa custa centavos)." },
  gemini: { name: "Gemini (Google) — tem cota grátis", models: ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-pro-preview"], keyUrl: "https://aistudio.google.com/apikey", keyHint: "Crie a chave grátis no Google AI Studio (aistudio.google.com/apikey)." },
  openai: { name: "OpenAI (ChatGPT)", models: ["gpt-6.2-sol", "gpt-6.2-astra", "gpt-5.6-sol"], keyUrl: "https://platform.openai.com/api-keys", keyHint: "Crie a chave em platform.openai.com → API keys." },
  ollama: { name: "Ollama (local, grátis, offline)", models: ["qwen3", "llama3.3", "gemma3"], keyUrl: "https://ollama.com", keyHint: "Instale o Ollama no PC e baixe um modelo (ex.: ollama pull qwen3). Não precisa de chave.", baseUrl: "http://localhost:11434/v1" },
  custom: { name: "Outro compatível com OpenAI", models: [], keyHint: "Informe o endereço base (termina em /v1) e a chave, se houver." },
};

export async function aiSettingsDialog() {
  const cur = await window.api.aiGetConfig();
  const st = { provider: cur.provider || "anthropic", model: cur.model || "", baseUrl: cur.baseUrl || "", key: "", hasKey: !!cur.hasKey, vision: cur.vision !== false };
  const modelInp = h("input", { type: "text", value: st.model || PROVIDERS[st.provider].models[0] || "", list: "ai-models" });
  const dl = h("datalist", { id: "ai-models" });
  const keyInp = h("input", { type: "password", placeholder: st.hasKey ? "•••••••• (chave salva — digite para trocar)" : "Cole aqui a sua chave de API" });
  const baseInp = h("input", { type: "text", value: st.baseUrl, placeholder: "https://…/v1" });
  const hint = h("p", { class: "hint" });
  const linkBtn = h("button", { class: "btn sm" }, "Abrir página da chave");
  const baseRow = field("Endereço da API", baseInp);
  const status = h("div", { class: "hint" });
  const fillModels = (list) => { dl.innerHTML = ""; for (const m of list) dl.appendChild(h("option", { value: m })); };
  const renderProv = () => {
    const p = PROVIDERS[st.provider];
    hint.textContent = p.keyHint;
    fillModels(p.models);
    baseRow.style.display = st.provider === "custom" || st.provider === "ollama" ? "" : "none";
    if (st.provider === "ollama" && !baseInp.value) baseInp.value = p.baseUrl;
    linkBtn.style.display = p.keyUrl ? "" : "none";
  };
  linkBtn.onclick = () => window.api.openExternal(PROVIDERS[st.provider].keyUrl);
  const prov = select({ label: "Provedor de IA", options: Object.entries(PROVIDERS).map(([value, p]) => ({ value, label: p.name })), value: st.provider, onChange: (v) => { st.provider = v; modelInp.value = PROVIDERS[v].models[0] || ""; renderProv(); } });
  renderProv();
  const save = async (test = false) => {
    const cfg = { provider: st.provider, model: modelInp.value.trim(), baseUrl: baseInp.value.trim(), vision: st.vision };
    if (keyInp.value.trim()) cfg.key = keyInp.value.trim();
    await window.api.aiSetConfig(cfg);
    if (test) {
      status.textContent = "Testando conexão…";
      const r = await window.api.aiTest();
      status.textContent = r.ok ? `✔ Funcionou! Resposta do modelo: “${String(r.text).slice(0, 80)}”` : `✖ ${r.error}`;
      status.className = r.ok ? "hint ok" : "hint err";
    }
  };
  const listBtn = button("Listar modelos", async () => { await save(false); status.textContent = "Buscando modelos…"; const r = await window.api.aiListModels(); if (r.error) { status.textContent = "✖ " + r.error; return; } fillModels(r.models); status.textContent = `${r.models.length} modelos disponíveis — clique no campo Modelo para escolher.`; }, { small: true });
  await modal({
    title: "Configurar IA", width: 580,
    body: h("div", { class: "form" },
      prov, field("Chave de API", keyInp), h("div", { class: "row" }, linkBtn), hint,
      field("Modelo", h("div", { class: "row" }, modelInp, dl, listBtn)), baseRow,
      checkbox({ label: "Enviar uma imagem do mapa para a IA no assistente (melhora sugestões, custa um pouco mais)", checked: st.vision, onChange: (v) => (st.vision = v) }),
      status,
      h("p", { class: "hint" }, "A chave fica guardada criptografada só neste computador e é usada apenas para falar direto com o provedor escolhido."),
    ),
    buttons: [{ label: "Testar conexão", onClick: async () => { await save(true); return false; } }, { label: "Salvar", kind: "primary", onClick: async () => { await save(false); toast("Configuração da IA salva.", "ok"); return true; } }],
  }).done;
  store.emit("ai-config");
}

// ================= IA: gerar mapa =================
const IDEAS = [
  ["Taverna", "Taverna de dois ambientes com salão principal, balcão, lareira, cozinha, despensa e três quartos para hóspedes."],
  ["Masmorra", "Masmorra antiga com sala de guarda, prisão com celas, sala do tesouro protegida por armadilhas, cripta e corredores escuros."],
  ["Caverna", "Caverna natural com lago subterrâneo, cristais brilhantes, ninho de uma criatura e uma passagem estreita."],
  ["Mina", "Mina de anões abandonada com trilhos, carrinhos, escoras de madeira, veios de minério e um poço desmoronado."],
  ["Floresta", "Clareira na floresta com uma trilha, um riacho com ponte, acampamento de bandidos e árvores densas ao redor."],
  ["Vila", "Pequena vila com estrada principal, praça com poço, ferraria, taverna, mercado com barracas e casas com telhados."],
  ["Templo", "Templo em ruínas com nave central de pilares, altar, sacristia, cripta e jardim abandonado."],
  ["Castelo", "Salão do trono de um castelo com antecâmara, guardas, biblioteca, quarto real e arsenal."],
];
export async function aiGenerateDialog() {
  const stat = await window.api.aiStatus();
  if (!stat.configured) {
    const go = await confirmDialog("A IA ainda não está configurada. Quer configurar agora? (Você também pode usar os geradores automáticos em Arquivo → Novo mapa, que funcionam sem IA.)", { title: "Configurar IA", ok: "Configurar" });
    if (go) await aiSettingsDialog();
    if (!(await window.api.aiStatus()).configured) return;
  }
  const st = { w: 30, h: 22, kind: "masmorra" };
  const ta = h("textarea", { rows: 6, placeholder: "Descreva o mapa… ex.: “Cripta de um necromante com 5 salas, um corredor com armadilhas, altar com círculo mágico e notas do mestre para cada sala.”" });
  const chips = h("div", { class: "chips" }, IDEAS.map(([n, t]) => h("button", { class: "chip", onclick: () => { ta.value = t; if (n === "Floresta" || n === "Vila") { st.kind = "exterior"; kinds.set("exterior"); } else if (n === "Caverna" || n === "Mina") { st.kind = "caverna"; kinds.set("caverna"); } else { st.kind = "masmorra"; kinds.set("masmorra"); } } }, n)));
  const kinds = segmented({ options: Object.entries(MAP_KINDS).map(([value, k]) => ({ value, label: k.name })), value: st.kind, onChange: (v) => (st.kind = v) });
  const res = await modal({
    title: "✦ Gerar mapa com IA", width: 640, cls: "ai",
    body: h("div", { class: "form" }, h("div", { class: "flabel" }, "Ideias rápidas"), chips, ta, field("Tipo", kinds), sizeFields(st), h("p", { class: "hint" }, "O mapa atual será substituído (dá para desfazer com Ctrl+Z). Depois é só ajustar com as ferramentas ou pedir mudanças ao Assistente.")),
    buttons: [{ label: "Cancelar", value: null }, { label: "✦ Gerar", kind: "primary ai", onClick: () => (ta.value.trim() ? "go" : (toast("Descreva o mapa primeiro.", "warn"), false)) }],
  }).done;
  if (res !== "go") return;
  const txt = h("div", { class: "hint" }, "Enviando…");
  const t0 = Date.now();
  const timer = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); txt.dataset.t = `${s}s`; }, 1000);
  const m = modal({ title: "✦ A IA está desenhando o mapa…", body: h("div", { class: "ai-wait" }, h("div", { class: "rune-spin" }), txt), width: 440, cls: "ai" });
  try {
    const r = await generateMap({ prompt: ta.value.trim(), width: st.w, height: st.h, kind: st.kind, onStatus: (s) => (txt.textContent = s) });
    clearInterval(timer);
    m.close();
    store.viewport.fit();
    store.emit("ai-log", { role: "assistant", text: r.message || "Mapa gerado.", applied: r.applied, warnings: r.warnings });
    store.emit("show-ai");
    toast(`Mapa gerado (${r.applied} operações)${r.warnings.length ? ` — ${r.warnings.length} avisos no painel da IA` : ""}.`, "ok", 5000);
  } catch (e) {
    clearInterval(timer);
    m.close();
    toast("A IA não conseguiu gerar: " + e.message, "error", 9000);
  }
}

// ================= Atalhos / Sobre =================
export function shortcutsDialog() {
  const rows = [
    ["Mover a vista", "Botão do meio ou Espaço + arrastar"], ["Zoom", "Roda do mouse (Ctrl+roda dentro das ferramentas)"], ["Desfazer / Refazer", "Ctrl+Z / Ctrl+Y"],
    ["Salvar / Abrir / Novo", "Ctrl+S / Ctrl+O / Ctrl+N"], ["Exportar", "Ctrl+E"], ["Grade / Encaixe", "G / S"], ["Ferramenta anterior ↔ Seleção", "X"],
    ["Apagar seleção", "Delete"], ["Duplicar / Copiar / Colar", "Ctrl+D / Ctrl+C / Ctrl+V"], ["Girar seleção 90°", "R (Shift+R: contrário)"], ["Andar acima / abaixo", "Page Up / Page Down"],
    ["Pincel maior / menor", "] / [ ou roda do mouse"], ["Apagar com pincel / recortar sala", "Segure Alt"], ["Objeto: girar", "Roda (Z+roda: 5°)"], ["Objeto: tamanho", "Alt+roda"], ["Objeto: próximo da lista", "Shift+roda"], ["Objeto: espelhar", "Segure A"],
    ["Camadas (objetos)", "1 2 3 4 · 7 acima das paredes · 9 acima dos telhados · Alt+1 abaixo da água · Alt+4 abaixo do piso"], ["Assistente de IA", "Ctrl+K"], ["Ajustar à tela", "Ctrl+0"],
  ];
  modal({ title: "Atalhos do teclado", width: 640, body: h("table", { class: "keys" }, rows.map(([a, b]) => h("tr", {}, h("td", {}, a), h("td", {}, h("kbd", {}, b))))) });
}
export function aboutDialog() {
  modal({ title: "Cartógrafo Arcano", width: 460, body: h("div", { class: "about" }, h("div", { class: "brand big" }, "Cartógrafo Arcano"), h("p", {}, "Editor de mapas de RPG no estilo Dungeondraft, com IA integrada."), h("p", { class: "hint" }, `Versão ${window.api?.version || "1.0.0"} · Feito para Guilherme e sua mesa.`), h("p", { class: "hint" }, "Fontes: SIL Open Font License. Texturas e objetos desenhados por código (próprios)."), h("p", { class: "hint" }, "Exportação Universal VTT compatível com o módulo Universal Battlemap Importer do Foundry VTT."), h("p", {}, h("button", { class: "btn sm", onclick: () => window.api?.openExternal?.(window.api?.repoUrl || "https://github.com/guilhermelive000-sketch/cartografo-arcano") }, "Página no GitHub"))) });
}
