import { TEX, generateTexture, texDims } from "../src/texgen/index.js";
window.runGallery = async (res, ids) => {
  const list = ids || Object.keys(TEX).filter(k => !k.startsWith("_"));
  const cols = 6, cell = 200, pad = 6;
  const rows = Math.ceil(list.length / cols);
  const cv = document.createElement("canvas"); cv.width = cols * (cell + pad); cv.height = rows * (cell + 24 + pad);
  document.body.appendChild(cv);
  const ctx = cv.getContext("2d"); ctx.fillStyle = "#222"; ctx.fillRect(0, 0, cv.width, cv.height);
  const times = {};
  for (let k = 0; k < list.length; k++) {
    const id = list[k]; const t0 = performance.now();
    const img = generateTexture(id, res);
    times[id] = Math.round(performance.now() - t0);
    const c2 = new OffscreenCanvas(img.width, img.height); c2.getContext("2d").putImageData(img, 0, 0);
    const x = (k % cols) * (cell + pad), y = Math.floor(k / cols) * (cell + 24 + pad);
    const pat = ctx.createPattern(c2, "repeat");
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = pat; 
    if (TEX[id].kind === "wall") { ctx.fillRect(0, 60, cell, img.height); ctx.fillRect(0, 60 + img.height + 8, cell, img.height);} else ctx.fillRect(0, 0, cell, cell);
    ctx.restore();
    ctx.fillStyle = "#ddd"; ctx.font = "13px sans-serif"; ctx.fillText(id + " " + times[id] + "ms", x + 2, y + cell + 16);
  }
  return times;
};
