// Helpers de interface (DOM puro, sem framework).
import { ICONS } from "./icons.js";

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function icon(name, size = 20) {
  const span = document.createElement("span");
  span.className = "ico";
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.dot}</svg>`;
  return span;
}

export function button(label, onClick, { kind = "", icon: ic = null, title = "", small = false, disabled = false } = {}) {
  return h("button", { class: `btn ${kind} ${small ? "sm" : ""}`.trim(), title: title || null, onclick: onClick, disabled }, ic ? icon(ic, small ? 15 : 17) : null, label ? h("span", {}, label) : null);
}

export function field(label, control, hint = null) {
  return h("label", { class: "field" }, h("span", { class: "flabel" }, label), control, hint ? h("small", { class: "hint" }, hint) : null);
}

export function slider({ label, min, max, step = 1, value, onInput, format = (v) => v, onChange = null }) {
  const out = h("span", { class: "sval" }, format(value));
  const inp = h("input", { type: "range", min, max, step, value });
  inp.addEventListener("input", () => { out.textContent = format(+inp.value); onInput?.(+inp.value); });
  if (onChange) inp.addEventListener("change", () => onChange(+inp.value));
  const wrap = h("div", { class: "slider" }, h("div", { class: "srow" }, h("span", { class: "flabel" }, label), out), inp);
  wrap.set = (v) => { inp.value = v; out.textContent = format(+v); };
  return wrap;
}

export function select({ label, options, value, onChange }) {
  const sel = h("select", {}, options.map((o) => h("option", { value: o.value, selected: String(o.value) === String(value) }, o.label)));
  sel.addEventListener("change", () => onChange(sel.value));
  return label ? field(label, sel) : sel;
}

export function checkbox({ label, checked, onChange, title = "" }) {
  const inp = h("input", { type: "checkbox", checked: !!checked });
  inp.addEventListener("change", () => onChange(inp.checked));
  const el = h("label", { class: "check", title: title || null }, inp, h("span", {}, label));
  el.set = (v) => { inp.checked = !!v; };
  return el;
}

export function colorInput({ label, value, onChange, onInput = null }) {
  const inp = h("input", { type: "color", value: value || "#ffffff" });
  inp.addEventListener("change", () => onChange(inp.value));
  if (onInput) inp.addEventListener("input", () => onInput(inp.value));
  return h("label", { class: "field color" }, h("span", { class: "flabel" }, label), inp);
}

export function segmented({ options, value, onChange, small = false }) {
  const wrap = h("div", { class: "seg" + (small ? " sm" : "") });
  const render = (v) => {
    wrap.innerHTML = "";
    for (const o of options) {
      const b = h("button", { class: "segb" + (String(o.value) === String(v) ? " on" : ""), title: o.title || null, onclick: () => { render(o.value); onChange(o.value); } }, o.icon ? icon(o.icon, 16) : null, o.label ? h("span", {}, o.label) : null);
      wrap.appendChild(b);
    }
  };
  render(value);
  wrap.set = render;
  return wrap;
}

export function section(title, ...children) {
  return h("div", { class: "psec" }, title ? h("div", { class: "ptitle" }, title) : null, ...children);
}

// ---- Avisos ----
let toastBox = null;
export function toast(msg, kind = "info", ms = 3200) {
  if (!toastBox) { toastBox = h("div", { class: "toasts" }); document.body.appendChild(toastBox); }
  const t = h("div", { class: "toast " + kind }, msg);
  toastBox.appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, ms);
  return t;
}

// ---- Janelas modais ----
export function modal({ title, body, buttons = [], width = 520, onClose = null, cls = "" }) {
  const back = h("div", { class: "modal-back" });
  const box = h("div", { class: "modal " + cls, style: { width: typeof width === "number" ? width + "px" : width } });
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const close = (val = null) => { back.remove(); document.removeEventListener("keydown", onKey, true); onClose?.(val); resolve(val); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(null); } };
  document.addEventListener("keydown", onKey, true);
  const head = h("div", { class: "modal-head" }, h("div", { class: "modal-title" }, title), h("button", { class: "x", title: "Fechar (Esc)", onclick: () => close(null) }, "×"));
  const foot = h("div", { class: "modal-foot" }, buttons.map((b) => h("button", { class: "btn " + (b.kind || ""), onclick: async () => { const v = b.onClick ? await b.onClick() : b.value; if (v !== false) close(v ?? b.value ?? true); } }, b.label)));
  box.append(head, h("div", { class: "modal-body" }, body), buttons.length ? foot : null);
  back.appendChild(box);
  back.addEventListener("mousedown", (e) => { if (e.target === back) close(null); });
  document.body.appendChild(back);
  setTimeout(() => box.querySelector("input,textarea,select")?.focus(), 30);
  return { close, done, el: box };
}

export function confirmDialog(message, { title = "Confirmar", ok = "Confirmar", danger = false } = {}) {
  return modal({ title, body: h("p", { class: "msg" }, message), width: 420, buttons: [{ label: "Cancelar", value: false }, { label: ok, kind: danger ? "danger" : "primary", value: true }] }).done.then((v) => !!v);
}

export function promptText({ title, label = "", value = "", multiline = false, placeholder = "", ok = "OK" }) {
  const inp = multiline ? h("textarea", { rows: 6, placeholder }, value) : h("input", { type: "text", value, placeholder });
  const m = modal({ title, body: h("div", {}, label ? h("div", { class: "flabel" }, label) : null, inp), width: 460, buttons: [{ label: "Cancelar", value: null }, { label: ok, kind: "primary", onClick: () => inp.value }] });
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && (!multiline || e.ctrlKey)) { e.preventDefault(); m.close(inp.value); } });
  return m.done;
}

export function escapeHtml(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
