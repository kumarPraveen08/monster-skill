import fs from 'node:fs';
import zlib from 'node:zlib';

/** Decode an 8-bit RGB or RGBA PNG to raw pixels (enough for frames FFmpeg and Chrome write). */
export function decodePng(file) {
  const b = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
  let i = 8;
  let width = 0;
  let height = 0;
  let channels = 3;
  const idat = [];
  while (i < b.length) {
    const len = b.readUInt32BE(i);
    const type = b.toString('ascii', i + 4, i + 8);
    if (type === 'IHDR') {
      width = b.readUInt32BE(i + 8);
      height = b.readUInt32BE(i + 12);
      channels = { 2: 3, 6: 4 }[b[i + 17]];
      if (b[i + 16] !== 8 || !channels) throw new Error(`Unsupported PNG in ${file}`);
    }
    if (type === 'IDAT') idat.push(b.subarray(i + 8, i + 8 + len));
    i += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= channels ? out[y * stride + x - channels] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? out[(y - 1) * stride + x - channels] : 0;
      let pred = 0;
      if (ft === 1) pred = a;
      else if (ft === 2) pred = up;
      else if (ft === 3) pred = (a + up) >> 1;
      else if (ft === 4) {
        const p = a + up - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      }
      out[y * stride + x] = (v + pred) & 255;
    }
  }
  return { width, height, channels, data: out };
}

