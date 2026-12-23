// Atualização automática: avisa quando há versão nova no GitHub, baixa e instala.
import { h, modal, toast, checkbox } from "./dom.js";
import { store } from "../core/store.js";
import { saveDoc, clearAutosave } from "../io/files.js";

const mb = (n) => (n / 1048576).toFixed(1).replace(".", ",") + " MB";
let busy = false;

export async function checkForUpdates({ manual = false } = {}) {
  if (!window.api?.updateCheck || busy) return;
  if (manual) toast("Procurando atualizações…", "info", 1500);
  const info = await window.api.updateCheck({ manual });
  if (!info || info.throttled) return;
  if (info.error) { if (manual) toast(info.error, "error", 7000); return; }
  if (!info.newer) { if (manual) upToDate(info); return; }
  if (info.skipped && !manual) return;
  offer(info);
}

function autoBox(info) {
  return checkbox({ label: "Procurar atualizações sempre que abrir o app", checked: info.auto !== false, onChange: (v) => window.api.updateSettings({ auto: v }) });
}

function upToDate(info) {
  const msg = info.latest
    ? `Você já está na versão mais recente (${info.current}).`
    : "Ainda não há versões publicadas no GitHub.";
  modal({
    title: "Atualizações",
    width: 440,
    body: h("div", { class: "form" }, h("p", { class: "msg" }, msg), autoBox(info)),
    buttons: [{ label: "OK", kind: "primary", value: true }],
  });
}

function offer(info) {
  const notes = (info.notes || "").replace(/\r/g, "").trim();
  const body = h("div", { class: "form update-offer" },
    h("p", { class: "msg" }, h("b", {}, `Versão ${info.latest}`), ` disponível — você está na ${info.current}.`),
    notes ? h("div", { class: "update-notes" }, notes.replace(/^#+\s*/gm, "").replace(/\*\*/g, "")) : null,
    info.canInstall
      ? h("p", { class: "hint" }, "O app baixa a atualização, fecha, instala e abre de novo sozinho. Seus mapas e configurações continuam onde estão.")
      : info.isPortable
        ? h("p", { class: "hint" }, "Você está usando a versão portátil: baixe o novo .exe na página de download e substitua o antigo.")
        : h("p", { class: "hint" }, "Baixe a nova versão na página de download."),
    autoBox(info),
  );
  const buttons = [
    { label: "Pular esta versão", value: "skip" },
    { label: "Depois", value: null },
  ];
  if (info.canInstall && info.setup) buttons.push({ label: `Atualizar agora (${mb(info.setup.size || 0)})`, kind: "primary", value: "install" });
  else buttons.push({ label: "Abrir página de download", kind: "primary", value: "page" });
  modal({ title: "✦ Nova versão do Cartógrafo Arcano", width: 560, body, buttons }).done.then(async (v) => {
    if (v === "skip") { await window.api.updateSettings({ skip: info.latest }); toast(`Ok, não vou avisar da versão ${info.latest}.`, "info", 3000); }
    else if (v === "page") window.api.openExternal(info.page);
    else if (v === "install") install(info);
  });
}

async function ensureSaved() {
  if (!store.history.isDirty()) return true;
  const v = await modal({
    title: "Alterações não salvas",
    width: 460,
    body: h("p", { class: "msg" }, "O app vai fechar para atualizar. Quer salvar o mapa antes?"),
    buttons: [{ label: "Cancelar", value: null }, { label: "Não salvar", kind: "danger", value: "discard" }, { label: "Salvar", kind: "primary", value: "save" }],
  }).done;
  if (v === "save") return await saveDoc();
  return v === "discard";
}

async function install(info) {
  if (!(await ensureSaved())) return;
  busy = true;
  const bar = h("div", { class: "bar" });
  const txt = h("div", { class: "hint" }, "Conectando…");
  const m = modal({ title: `Baixando a versão ${info.latest}…`, width: 440, body: h("div", {}, h("div", { class: "progress" }, bar), txt) });
  const off = window.api.onUpdateProgress(({ p, got, total }) => {
    bar.style.width = Math.round(p * 100) + "%";
    txt.textContent = total ? `${mb(got)} de ${mb(total)}` : mb(got);
  });
  const r = await window.api.updateDownload(info.setup);
  off();
  if (r?.error) { busy = false; m.close(); toast(r.error, "error", 8000); return; }
  bar.style.width = "100%";
  txt.textContent = "Pronto! Fechando para instalar — o app abre de novo sozinho em alguns segundos.";
  await clearAutosave();
  setTimeout(async () => {
    const res = await window.api.updateInstall();
    if (res?.error) { busy = false; m.close(); toast(res.error, "error", 8000); }
  }, 1200);
}
