// Gravador de PNG em streaming (imagens gigantes sem estourar a memória).
const fs = require("fs");
const zlib = require("zlib");

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf, crc = 0) {
  if (zlib.crc32) return zlib.crc32(buf, crc);
  let c = ~crc >>> 0;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

class PngWriter {
  constructor(file, width, height) {
    this.fd = fs.openSync(file, "w");
    this.w = width; this.h = height; this.rows = 0;
    fs.writeSync(this.fd, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    this.chunk("IHDR", ihdr);
    this.deflate = zlib.createDeflate({ level: 6, memLevel: 9 });
    this.pending = [];
    this.deflate.on("data", (d) => this.chunk("IDAT", d));
    this.done = new Promise((r) => this.deflate.on("end", r));
  }
  chunk(type, data) {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0, 0);
    fs.writeSync(this.fd, len); fs.writeSync(this.fd, td); fs.writeSync(this.fd, crc);
  }
  async addRows(rgba) {
    const buf = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
    const stride = this.w * 4;
    const n = Math.floor(buf.length / stride);
    for (let y = 0; y < n; y++) {
      const line = Buffer.allocUnsafe(stride + 1);
      line[0] = 0;
      buf.copy(line, 1, y * stride, (y + 1) * stride);
      if (!this.deflate.write(line)) await new Promise((r) => this.deflate.once("drain", r));
    }
    this.rows += n;
  }
  async end() {
    this.deflate.end();
    await this.done;
    this.chunk("IEND", Buffer.alloc(0));
    fs.closeSync(this.fd);
  }
}

module.exports = { PngWriter };
