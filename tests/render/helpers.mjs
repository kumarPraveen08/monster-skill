import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { browserExecutable } from '../../src/render/engine.mjs';
import { runFfmpeg } from '../../src/render/ffmpeg.mjs';

export function browserMissing() {
  try {
    browserExecutable();
    return false;
  } catch (err) {
    return `render tests need the browser: ${err.message}`;
  }
}

/** One hash per decoded frame: every frame is decoded and re-encoded as PNG by the same FFmpeg, then hashed. */
export async function frameHashes(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-frames-'));
  try {
    await runFfmpeg(['-i', file, '-map', '0:v:0', '-pix_fmt', 'rgb24', '-c:v', 'png', '-f', 'image2', path.join(dir, '%06d.png')]);
    return fs.readdirSync(dir).sort().map((f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function probe(file) {
  const { stdout } = await runFfmpeg(['-v', 'error', '-show_entries', 'stream=codec_name,width,height:format=duration', '-of', 'json', file], { bin: 'ffprobe' });
  const j = JSON.parse(stdout);
  return { ...j.streams[0], duration: Number(j.format.duration) };
}

export function pngSize(file) {
  const b = fs.readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

export const cutSpec = () => ({
  version: 1,
  title: 'cache test',
  canvas: { aspect: '1:1', fps: 30, background: '#222222', resolution: '720p' },
  scenes: ['one', 'two', 'three'].map((id, i) => ({
    id,
    duration: 1,
    layers: [{ id: 't', type: 'text', text: `Scene ${i + 1}`, size: 0.1, animations: [{ preset: 'rise', duration: 0.5 }] }],
  })),
});

/** Decode an 8-bit RGB or RGBA PNG to raw pixels (enough for frames FFmpeg and Chrome write). */
export function decodePng(file) {
  const b = fs.readFileSync(file);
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

/**
 * Mean and largest per-channel difference between two PNG frames of the same size, and the
 * share of channel values that differ by more than `big`.
 */
export function frameDifference(fileA, fileB, big = 48) {
  const a = decodePng(fileA);
  const b = decodePng(fileB);
  if (a.width !== b.width || a.height !== b.height) throw new Error('frames differ in size');
  const n = a.width * a.height;
  let sum = 0;
  let max = 0;
  let over = 0;
  for (let p = 0; p < n; p++) {
    for (let ch = 0; ch < 3; ch++) {
      const d = Math.abs(a.data[p * a.channels + ch] - b.data[p * b.channels + ch]);
      sum += d;
      if (d > max) max = d;
      if (d > big) over++;
    }
  }
  return { mean: sum / (n * 3), max, over: over / (n * 3) };
}

/** Decode a video to PNG frames in a new folder and return their paths. */
export async function videoFrames(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-vframes-'));
  await runFfmpeg(['-i', file, '-map', '0:v:0', '-pix_fmt', 'rgb24', '-c:v', 'png', '-f', 'image2', path.join(dir, '%06d.png')]);
  return fs.readdirSync(dir).sort().map((f) => path.join(dir, f));
}
