// Gera texturas fora da thread principal (a tela não trava).
import { generateTexture } from "../texgen/index.js";

self.onmessage = async (ev) => {
  const { id, res, key, wantPng } = ev.data;
  try {
    const img = generateTexture(id, res);
    let png = null;
    if (wantPng && typeof OffscreenCanvas !== "undefined") {
      const c = new OffscreenCanvas(img.width, img.height);
      c.getContext("2d").putImageData(img, 0, 0);
      const blob = await c.convertToBlob({ type: "image/png" });
      png = await blob.arrayBuffer();
    }
    const transfer = [img.data.buffer];
    if (png) transfer.push(png);
    self.postMessage({ key, ok: true, w: img.width, h: img.height, data: img.data, png }, transfer);
  } catch (e) {
    self.postMessage({ key, ok: false, error: String(e && e.stack || e) });
  }
};
