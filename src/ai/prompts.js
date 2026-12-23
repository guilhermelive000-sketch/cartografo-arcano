// Instruções e catálogo enviados para a IA.
import { store, level } from "../core/store.js";
import { TEX, texList, WALL_STYLES, ROOF_STYLES, ROCK_STYLES } from "../texgen/index.js";
import { ASSETS, CATEGORIES, assetList } from "../assets/index.js";
import { PORTAL_KINDS } from "../render/portals.js";
import { PATH_STYLES } from "../render/paths.js";
import { WATER_STYLES } from "../render/water.js";
import { LIGHT_PRESETS } from "../tools/place.js";
import { FURNISH } from "./executor.js";
import { bboxOfMulti } from "../core/geom.js";
import { FONTS } from "../ui/fonts.js";

const ids = (o) => Object.keys(o).join(", ");

export function catalog() {
  const tx = (k) => texList(k).map((t) => t.id).join(", ");
  const assets = CATEGORIES.filter((c) => c.id !== "custom" || assetList("custom").length).map((c) => {
    const list = assetList(c.id);
    if (!list.length) return "";
    return `- ${c.name}: ` + list.map((a) => `${a.id} ${a.size[0]}x${a.size[1]}${a.wallAlign ? "*" : ""}${a.light ? "☼" : ""}${a.colorable ? "🎨" : ""}`).join(", ");
  }).filter(Boolean).join("\n");
  return `## Catálogo (use EXATAMENTE estes ids)
Pisos de sala: ${tx("floor")}
Terrenos: ${tx("terrain")}
Padrões extras: ${tx("pattern")}
Estilos de parede: ${ids(WALL_STYLES)}, none
Portas/janelas (type): ${ids(PORTAL_KINDS)}
Telhados (style): ${ids(ROOF_STYLES)} | tipos: quatro_aguas, duas_aguas, conico, plano
Caminhos (style): ${ids(PATH_STYLES)}
Água (style): ${ids(WATER_STYLES)}
Rocha de caverna: ${ids(ROCK_STYLES)}
Luzes (preset): ${ids(LIGHT_PRESETS)}
Temas de mobília (furnish): ${ids(FURNISH)}
Fontes: ${FONTS.filter((f) => !f.system).map((f) => f.family).join(", ")}
Objetos (id LxA em células; * = encostar na parede, ☼ = cria luz sozinho, 🎨 = aceita "color"):
${assets}`;
}

const OPS = `## Operações (campo "ops", executadas em ordem)
Coordenadas em CÉLULAS da grade (1 célula = 1,5 m / 5 pés). Origem (0,0) no canto superior esquerdo, x → direita, y ↓ baixo.
- {"op":"map","width":30,"height":22,"kind":"masmorra|exterior|caverna","name":"...","base":"grama","ambient":0.2,"ambientColor":"#1c2033"}  → recomeça o andar do zero (use só para gerar mapa novo). ambient: 0 = breu, 1 = dia.
- {"op":"room","id":"salao","name":"Salão","x":2,"y":2,"w":10,"h":8,"floor":"tabuas","wall":"pedra"}  → sala retangular (ou "points":[[x,y],...] para polígono, ou "shape":"ellipse"). Use inteiros. Salas vizinhas devem COMPARTILHAR a parede (ex.: uma termina em x=12 e a outra começa em x=12).
- {"op":"corridor","from":"salao","to":"cozinha","width":1,"floor":"pedra_masmorra","wall":"pedra","door":"porta|arco|vazio"} → corredor automático (abre passagem nas duas salas). Ou "points":[[x,y],...] para traçar.
- {"op":"door","between":["salao","cozinha"],"type":"porta"} → porta na parede comum de salas vizinhas.
- {"op":"door","room":"salao","side":"n|s|l|o","type":"porta_dupla","offset":0.5,"count":1} → porta/janela num lado da sala (n=norte/cima, s=sul/baixo, l=leste/direita, o=oeste/esquerda). Use "type":"janela" para janelas.
- {"op":"wall","points":[[x,y],...],"style":"pedra","closed":false} → parede livre (divisórias, ruínas, muros).
- {"op":"furnish","room":"quarto_1","theme":"quarto","density":1} → mobília automática bem distribuída (PREFIRA isto para decorar salas).
- {"op":"objects","asset":"mesa_redonda" ou "assets":[...],"room":"salao" ou "area":[x,y,w,h],"count":3,"arrange":"random|grid|walls|center|corners|around:mesa_redonda","per":4,"side":"n"} → vários objetos sem sobreposição. "around:<objeto>" põe cadeiras em volta das mesas.
- {"op":"object","asset":"lareira","x":5.5,"y":2.5,"rot":0,"scale":1,"color":"#7a2a2a"} → objeto exato (centro). rot em graus; a frente do objeto aponta para +y (baixo) com rot 0; objetos * encostados na parede norte usam rot 0, sul 180, leste 90, oeste 270.
- {"op":"light","x":5,"y":5,"preset":"tocha","radius":5} | {"op":"lights","room":"salao","count":4,"asset":"tocha"} (tochas nas paredes).
- {"op":"ambient","enabled":true,"brightness":0.15,"color":"#1c2033"}
- {"op":"terrain","texture":"terra","shape":{...}} pinta terreno (bordas suaves). {"op":"terrain","texture":"grama","fill":true} troca a base. {"op":"terrain_noise","texture":"folhas","cover":0.3,"area":[x,y,w,h]} manchas naturais.
  Formas: {"rect":[x,y,w,h]} | {"circle":[x,y,raio]} | {"ellipse":[x,y,rx,ry]} | {"polygon":[[x,y],...]} | {"line":[[x,y],...],"width":2}
- {"op":"water","style":"lago","shape":{...}} lagos/mar/pântano/lava pintados. {"op":"river","points":[[x,y],...],"width":2.5,"style":"rio|riacho|rio_lava"}.
- {"op":"cave","shape":{...},"style":"rocha_cinza","floor":"pedra_caverna","fill":"all|band"} cava caverna na rocha (all = rocha cobre o resto do mapa; band = só uma faixa de rocha ao redor, para entrada de caverna em mapa externo). {"op":"cave","open":true,"shape":{...}} abre a rocha (entrada). {"op":"cave_generate","area":[x,y,w,h],"density":0.45} caverna orgânica automática.
- {"op":"path","style":"estrada_terra","points":[[x,y],...],"width":2} estradas, trilhas, cercas, muros baixos, trilhos de mina, pontes, penhascos.
- {"op":"pattern","texture":"paralelepipedo","shape":{...},"opacity":1,"color":null} piso livre (praças, tapetes de pedra, escombros).
- {"op":"scatter","assets":["arvore_carvalho","arbusto"],"area":[x,y,w,h] ou "shape":{...},"density":0.4,"avoid_rooms":true} espalha árvores/pedras/plantas sem sobrepor (evita salas, estradas e água; em caverna fica só no chão escavado). Use "count":N no lugar de density para uma quantidade exata (ex.: 4 cristais).
- {"op":"roof","room":"casa_1","type":"quatro_aguas","style":"telha","chimney":true} telhado sobre a sala (mapas externos de vila).
- {"op":"label","text":"Taverna do Javali","x":10,"y":1,"size":0.9,"font":"Cinzel"} texto no mapa (ou "room":"id" para centralizar).
- {"op":"note","room":"salao","title":"Salão","text":"Texto para ler aos jogadores…\\n\\nSegredo do mestre: …"} nota do mestre (não aparece na imagem).
- {"op":"set_room","room":"salao","floor":"marmore","wall":"marmore","name":"..."} | {"op":"remove_room","room":"x"} | {"op":"remove","ids":[...]} | {"op":"remove","kind":"objects","room":"salao","asset":"barril"} | {"op":"clear"}
- {"op":"generate","kind":"dungeon|cave|forest|village","area":[x,y,w,h],"seed":123} gerador procedural pronto (use quando o pedido for genérico).`;

const GUIDE = `## Boas práticas
- Pense como um cartógrafo de RPG: o mapa precisa ser jogável (passagens de 1 a 2 células, salas de 4x4 a 14x12, espaço para miniaturas circularem).
- Deixe 1 a 2 células de margem nas bordas do mapa. Nada fora de 0..largura / 0..altura.
- Masmorras: salas conectadas por corredores/portas, chão "pedra_masmorra"/"pedra_lajota", paredes "pedra_escura"/"pedra", ambient 0.1–0.25 e luzes (tochas, braseiros, velas).
- Exteriores: kind "exterior", base "grama" (ou areia/neve), manchas com terrain_noise, estradas com path, árvores com scatter, construções com room + roof. Iluminação desligada de dia (ambient enabled false) ou luar à noite.
- Cavernas: kind "caverna", cave_generate ou várias formas "cave" em sequência, estalagmites/cristais/cogumelos, água com op water, ambient 0.08–0.15.
- Vilas/cidades: casas com paredes "enxaimel"/"madeira"/"pedra", portas viradas para a rua, telhados variados, praça com poço/fonte, barracas de feira.
- Use "furnish" em cada sala relevante e complemente com objetos específicos do pedido.
- Dê nomes evocativos em português às salas e crie notas do mestre curtas para salas importantes quando fizer sentido.
- Evite listas enormes de objetos individuais: prefira furnish/objects/scatter.`;

export function systemPrompt(mode = "assist") {
  return `Você é o assistente de IA do Cartógrafo Arcano, um editor de mapas de batalha de RPG (vista de cima, grade quadrada) parecido com o Dungeondraft. Você cria e edita mapas emitindo OPERAÇÕES em JSON que o programa executa.

Responda SEMPRE com UM único objeto JSON válido, sem texto fora dele, no formato:
{"message":"resposta curta em português do Brasil para o usuário","ops":[ ... ]}
Se o pedido for só uma pergunta, responda em "message" e deixe "ops" vazio.
${mode === "generate" ? "\nTAREFA: gerar um mapa NOVO e completo. A primeira operação deve ser {\"op\":\"map\",...}. Capriche: estrutura, mobília, iluminação, detalhes, nomes e notas.\n" : "\nTAREFA: editar o mapa atual conforme o pedido, preservando o que já existe (não use a operação map). Use os ids de sala do estado do mapa.\n"}
${OPS}

${GUIDE}

${catalog()}`;
}

export function mapSummary() {
  const doc = store.doc, L = level();
  const lines = [];
  lines.push(`Mapa "${doc.name}" — ${doc.width}x${doc.height} células. Andar "${L.name}" (${L.kind}). Terreno ${L.terrain.enabled ? "ativo (base " + L.terrain.layers[0].tex + ")" : "desligado (fundo escuro)"}. Iluminação ${L.ambient.enabled ? "ligada, luz ambiente " + L.ambient.brightness : "desligada"}.`);
  const named = new Map(L.rooms.map((r) => [r.bid, r]));
  const roomLines = [];
  for (const b of L.buildings) {
    const bb = bboxOfMulti(b.poly);
    const r = named.get(b.id);
    const inside = L.objects.filter((o) => o.x >= bb.x0 && o.x <= bb.x1 && o.y >= bb.y0 && o.y <= bb.y1);
    const counts = {};
    for (const o of inside) counts[o.asset] = (counts[o.asset] || 0) + 1;
    const objs = Object.entries(counts).map(([k, v]) => `${k}×${v}`).join(", ");
    roomLines.push(`- ${r ? `id "${r.id}" "${r.name}"` : `prédio ${b.id} (sem nome)`}: x=${round(bb.x0)} y=${round(bb.y0)} w=${round(bb.x1 - bb.x0)} h=${round(bb.y1 - bb.y0)}, piso ${b.floor}, parede ${b.wall}${objs ? `; objetos: ${objs}` : "; vazia"}`);
  }
  lines.push(roomLines.length ? "Salas:\n" + roomLines.join("\n") : "Salas: nenhuma.");
  const outside = L.objects.filter((o) => !L.buildings.some((b) => { const bb = bboxOfMulti(b.poly); return o.x >= bb.x0 && o.x <= bb.x1 && o.y >= bb.y0 && o.y <= bb.y1; }));
  if (outside.length) { const c = {}; for (const o of outside) c[o.asset] = (c[o.asset] || 0) + 1; lines.push("Objetos fora das salas: " + Object.entries(c).map(([k, v]) => `${k}×${v}`).join(", ")); }
  if (L.portals.length) { const c = {}; for (const p of L.portals) c[p.kind] = (c[p.kind] || 0) + 1; lines.push("Portas/janelas: " + Object.entries(c).map(([k, v]) => `${k}×${v}`).join(", ")); }
  if (L.lights.length) lines.push(`Luzes: ${L.lights.length}`);
  if (L.paths.length) lines.push("Caminhos: " + L.paths.map((p) => `${p.style} (${p.points.length} pontos)`).join(", "));
  if (L.water.mask && !L.water.mask.isEmpty()) lines.push(`Água pintada: sim (${L.water.style})`);
  if (L.cave.dug && !L.cave.dug.isEmpty()) lines.push(`Caverna escavada: sim (rocha ${L.cave.style}, ${L.cave.fill === "band" ? "faixa" : "andar todo"})`);
  if (L.roofs.length) lines.push(`Telhados: ${L.roofs.length}`);
  if (L.labels.length) lines.push("Textos: " + L.labels.map((l) => `"${l.text}"`).join(", "));
  if (L.notes.length) lines.push("Notas: " + L.notes.map((n) => `"${n.title}"`).join(", "));
  const sel = store.selection;
  if (sel.length) {
    const desc = sel.slice(0, 12).map((s) => { const e = L[s.kind]?.find((x) => x.id === s.id); if (!e) return null; if (s.kind === "objects") return `objeto ${e.id} (${e.asset}) em (${round(e.x)}, ${round(e.y)})`; if (s.kind === "buildings") { const r = named.get(e.id); return `sala ${r ? `"${r.id}"` : e.id}`; } return `${s.kind} ${e.id}`; }).filter(Boolean);
    lines.push("Seleção atual do usuário: " + desc.join("; "));
  }
  return lines.join("\n");
}
const round = (v) => Math.round(v * 10) / 10;

// Extrai o JSON da resposta (aceita texto em volta, ```json, e respostas cortadas)
export function parseAIResponse(text) {
  if (!text) return { message: "", ops: [], partial: false };
  let t = String(text).trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  if (start < 0) return { message: t, ops: [], partial: false };
  t = t.slice(start);
  try { const j = JSON.parse(t); return { message: j.message || j.mensagem || "", ops: Array.isArray(j.ops) ? j.ops : [], partial: false }; } catch {}
  // tenta até o último } válido
  for (let end = t.lastIndexOf("}"); end > 0; end = t.lastIndexOf("}", end - 1)) {
    try { const j = JSON.parse(t.slice(0, end + 1)); return { message: j.message || "", ops: Array.isArray(j.ops) ? j.ops : [], partial: false }; } catch {}
    if (t.length - end > 200000) break;
  }
  // recuperação de resposta cortada: lê objetos completos dentro de "ops"
  const msg = (t.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/) || [])[1];
  const opsAt = t.indexOf('"ops"');
  const ops = [];
  if (opsAt >= 0) {
    let i = t.indexOf("[", opsAt) + 1, depth = 0, s0 = -1, inStr = false, esc = false;
    for (; i > 0 && i < t.length; i++) {
      const ch = t[i];
      if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') { inStr = true; continue; }
      if (ch === "{") { if (depth === 0) s0 = i; depth++; }
      else if (ch === "}") { depth--; if (depth === 0 && s0 >= 0) { try { ops.push(JSON.parse(t.slice(s0, i + 1))); } catch {} s0 = -1; } }
      else if (ch === "]" && depth === 0) break;
    }
  }
  return { message: msg ? JSON.parse(`"${msg}"`) : "", ops, partial: true };
}
