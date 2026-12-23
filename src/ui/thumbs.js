// Miniaturas de texturas e objetos + seletores.
import { h, icon } from "./dom.js";
import { TEX, texList } from "../texgen/index.js";
import { getTex, onTexturesChanged } from "../render/textures.js";
import { ASSETS, CATEGORIES, assetList } from "../assets/index.js";
import { assetRaster } from "../render/objects.js";

const texThumbs = new Set();
onTexturesChanged((id) => { for (const t of texThumbs) if (t.texId === id) t.redraw(); });

export function texThumb(id, size = 56, { strip = false } = {}) {
  const c = h("canvas", { class: "thumb", width: size * 2, height: size * 2 });
  c.style.width = size + "px"; c.style.height = size + "px";
  c.texId = id;
  c.redraw = () => {
    if (!c.isConnected && c._drawn) { texThumbs.delete(c); return; }
    const ctx = c.getContext("2d");
    const d = TEX[id];
    ctx.fillStyle = d?.color || "#555"; ctx.fillRect(0, 0, c.width, c.height);
    const t = getTex(id, 32);
    if (t) {
      const pat = ctx.createPattern(t.img, "repeat");
      const k = (c.width / 1.5) / t.res; // ~1,5 célula na miniatura
      pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
      ctx.fillStyle = pat;
      if (d?.kind === "wall") { const th = (d.thick || 0.3) * (c.width / 1.5); ctx.fillStyle = "#1c1d22"; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = pat; ctx.save(); ctx.translate(0, c.height / 2 - th / 2); const p2 = ctx.createPattern(t.img, "repeat"); p2.setTransform(new DOMMatrix([k, 0, 0, th / t.h, 0, 0])); ctx.fillStyle = p2; ctx.fillRect(0, 0, c.width, th); ctx.strokeStyle = d.outline || "#000"; ctx.lineWidth = 3; ctx.strokeRect(-2, 0, c.width + 4, th); ctx.restore(); }
      else ctx.fillRect(0, 0, c.width, c.height);
      c._drawn = true;
    }
  };
  texThumbs.add(c);
  c.redraw();
  return c;
}

export function assetThumb(id, size = 64, color = null) {
  const c = h("canvas", { class: "thumb", width: size * 2, height: size * 2 });
  c.style.width = size + "px"; c.style.height = size + "px";
  const a = ASSETS[id];
  if (!a) return c;
  const draw = () => {
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    const maxDim = Math.max(a.size[0], a.size[1]);
    const res = (c.width * 0.86) / maxDim;
    const r = assetRaster(a, 0, a.colorable ? (color || a.colorable) : null, Math.min(160, res));
    const w = r.wc * res, hh = r.hc * res;
    ctx.drawImage(r.canvas, (c.width - w) / 2, (c.height - hh) / 2, w, hh);
  };
  // desenha quando entrar na tela (lista grande)
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((ents) => { if (ents.some((e) => e.isIntersecting)) { io.disconnect(); draw(); } });
    queueMicrotask(() => io.observe(c));
  } else draw();
  return c;
}

// Grade de texturas para escolher
export function texPicker({ kinds = ["floor"], value, onPick, size = 52, extra = [] }) {
  const wrap = h("div", { class: "texgrid" });
  const list = [...extra, ...kinds.flatMap((k) => texList(k))];
  const render = (v) => {
    wrap.innerHTML = "";
    for (const t of list) {
      const id = t.id;
      const b = h("button", { class: "texcell" + (id === v ? " on" : ""), title: t.name, onclick: () => { render(id); onPick(id); } }, id === "none" ? h("div", { class: "thumb none", style: { width: size + "px", height: size + "px" } }, "∅") : texThumb(id, size), h("span", {}, t.name));
      wrap.appendChild(b);
    }
  };
  render(value);
  wrap.set = render;
  return wrap;
}

// Biblioteca de objetos (estilo Dungeondraft)
export function assetLibrary({ multi = false, selected = [], onChange, height = null }) {
  let cat = "todos";
  let q = "";
  let sel = new Set(selected);
  const grid = h("div", { class: "libgrid" });
  if (height) grid.style.maxHeight = height;
  const search = h("input", { type: "search", placeholder: "Buscar objeto (ex.: mesa, árvore, tocha)…", class: "libsearch" });
  const chips = h("div", { class: "chips" });
  const renderChips = () => {
    chips.innerHTML = "";
    const cats = [{ id: "todos", name: "Todos" }, ...CATEGORIES.filter((c) => assetList(c.id).length)];
    for (const c of cats) chips.appendChild(h("button", { class: "chip" + (cat === c.id ? " on" : ""), onclick: () => { cat = c.id; renderChips(); renderGrid(); } }, c.name.split(" e ")[0]));
  };
  const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const renderGrid = () => {
    grid.innerHTML = "";
    const nq = norm(q);
    const items = Object.values(ASSETS).filter((a) => (cat === "todos" || a.cat === cat) && (!nq || norm(a.name + " " + a.id + " " + (a.tags || []).join(" ")).includes(nq)));
    if (!items.length) grid.appendChild(h("div", { class: "empty" }, "Nada encontrado."));
    for (const a of items) {
      const b = h("button", { class: "libcell" + (sel.has(a.id) ? " on" : ""), title: `${a.name} (${a.size[0]}×${a.size[1]})` }, assetThumb(a.id, 58), h("span", {}, a.name));
      b.onclick = () => {
        if (multi) { sel.has(a.id) ? sel.delete(a.id) : sel.add(a.id); }
        else sel = new Set([a.id]);
        for (const el of grid.children) el.classList.toggle("on", sel.has(el.dataset.id));
        onChange([...sel]);
      };
      b.dataset.id = a.id;
      grid.appendChild(b);
    }
  };
  search.addEventListener("input", () => { q = search.value; renderGrid(); });
  renderChips(); renderGrid();
  const el = h("div", { class: "library" }, search, chips, grid);
  el.refresh = () => { renderChips(); renderGrid(); };
  el.setSelected = (ids) => { sel = new Set(ids); for (const b of grid.children) b.classList?.toggle("on", sel.has(b.dataset.id)); };
  el.next = (dir = 1) => {
    const items = [...grid.querySelectorAll(".libcell")].map((b) => b.dataset.id);
    if (!items.length) return null;
    const cur = [...sel][0];
    let i = items.indexOf(cur);
    i = (i + dir + items.length) % items.length;
    sel = new Set([items[i]]);
    for (const b of grid.children) b.classList?.toggle("on", sel.has(b.dataset.id));
    grid.querySelector(".libcell.on")?.scrollIntoView({ block: "nearest" });
    onChange([...sel]);
    return items[i];
  };
  return el;
}
