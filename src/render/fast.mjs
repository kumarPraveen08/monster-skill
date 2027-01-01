// The no-browser engine: the same scene components, drawn to HTML in Node and painted by
// Takumi (a Rust renderer). It draws 2D scenes many times faster than a browser; scenes it
// can't draw (3D, video clips, pictures from the web) stay with the browser engine.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { layout, REPO_ROOT } from '../lib/paths.mjs';
import { sceneStyle } from '../../engine/lib/style.js';

const require = createRequire(import.meta.url);
const ENGINE = path.join(REPO_ROOT, 'engine');
const SHIM = path.join(ENGINE, 'fast', 'remotion-shim.jsx');
const NO_3D = path.join(ENGINE, 'fast', 'no-3d.jsx');
const THREE_D = /(three-common|Model3DLayer|MapGlobe)\.jsx$/;

/** Why a scene needs the browser engine, or null when the fast engine can draw it. */
export function browserOnlyReason(spec, scene, styles) {
  const style = sceneStyle(spec, scene, styles);
  if (style?.kind === '3d') return `its style "${style.id ?? style.family}" is 3D`;
  const mapView = (l) => l.view ?? style?.options?.view ?? '2d';
  for (const l of scene.layers ?? []) {
    if (l.type === 'video') return 'it has a video clip';
    if (l.type === 'model3d') return 'it has a 3D model';
    if (l.type === 'map' && mapView(l) === '3d') return 'it has a 3D globe';
    if (typeof l.src === 'string' && /^https:\/\//.test(l.src)) return 'it has a picture from the web';
  }
  if (typeof spec.brand?.logo === 'string' && /^https:\/\//.test(spec.brand.logo)) return 'the brand logo is from the web';
  return null;
}

/** Segments whose every frame the fast engine can draw: their scene and, in a transition, its neighbour. */
export function fastSegments(spec, timeline, styles) {
  const ok = spec.scenes.map((s) => browserOnlyReason(spec, s, styles) === null);
  return timeline.segments.map((seg) => ok[seg.index] && (seg.outgoingFrames === 0 || ok[seg.index + 1]) && (seg.incomingFrames === 0 || ok[seg.index - 1]));
}

function engineHash() {
  const h = crypto.createHash('sha256');
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(jsx?|json)$/.test(f)) h.update(p.slice(ENGINE.length)).update(fs.readFileSync(p));
    }
  };
  walk(ENGINE);
  return h.digest('hex').slice(0, 16);
}

let built = null;
/** Build engine/fast/entry.jsx for Node once per engine version, and load it. */
export function loadFastEngine(env = process.env) {
  built ??= buildFastEngine(env);
  return built;
}

async function buildFastEngine(env) {
  const out = path.join(layout(env).cache, 'fast-engine', `${engineHash()}.mjs`);
  if (!fs.existsSync(out)) {
    const esbuild = await import('esbuild');
    const realRemotion = require.resolve('remotion');
    await fsp.mkdir(path.dirname(out), { recursive: true });
    await esbuild.build({
      entryPoints: [path.join(ENGINE, 'fast', 'entry.jsx')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: `${out}.tmp-${process.pid}.mjs`,
      jsx: 'automatic',
      loader: { '.js': 'jsx' },
      logLevel: 'error',
      // Engine files get the stand-in; the stand-in and packages get the real Remotion.
      plugins: [{
        name: 'remotion-shim',
        setup(b) {
          b.onResolve({ filter: THREE_D }, () => ({ path: NO_3D }));
          b.onResolve({ filter: /^remotion$/ }, (args) => (args.importer === SHIM || args.importer.includes(`${path.sep}node_modules${path.sep}`) ? { path: realRemotion } : { path: SHIM }));
        },
      }],
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    });
    // Another render may have finished the same build first (Windows won't replace a file).
    await fsp.rename(`${out}.tmp-${process.pid}.mjs`, out).catch(async (err) => {
      await fsp.rm(`${out}.tmp-${process.pid}.mjs`, { force: true });
      if (!fs.existsSync(out)) throw err;
    });
  }
  return import(pathToFileURL(out).href);
}

const FONT_FILES = [
  ['Inter', 400, '@fontsource/inter/files/inter-latin-400-normal.woff2'],
  ['Inter', 600, '@fontsource/inter/files/inter-latin-600-normal.woff2'],
  ['Inter', 700, '@fontsource/inter/files/inter-latin-700-normal.woff2'],
  ['Inter', 800, '@fontsource/inter/files/inter-latin-800-normal.woff2'],
  ['Noto Sans Devanagari', 400, '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2'],
  ['Noto Sans Devanagari', 700, '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-700-normal.woff2'],
];

/** A Takumi renderer with the bundled fonts and the spec's brand font. */
export async function fastRenderer(spec, { publicDir }) {
  const { Renderer } = await import('@takumi-rs/core');
  const r = new Renderer();
  for (const [name, weight, file] of FONT_FILES) await r.registerFont({ name, weight, data: fs.readFileSync(require.resolve(file)) });
  if (spec.brand?.font?.src) await r.registerFont({ name: spec.brand.font.family, data: fs.readFileSync(path.join(publicDir, spec.brand.font.src)) });
  return r;
}

const imageCache = new Map();
function imagesIn(html, publicDir) {
  const list = [];
  for (const m of html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)) {
    const src = m[1].replace(/&amp;/g, '&');
    if (list.some((i) => i.src === src)) continue;
    const file = path.join(publicDir, src.replace(/^\//, ''));
    if (!imageCache.has(file)) imageCache.set(file, fs.readFileSync(file));
    list.push({ src, data: imageCache.get(file) });
  }
  return list;
}

/**
 * Draw frames [from, to) of a staged spec as PNG files named like Remotion's
 * (element-<frame>.png). Returns the file paths.
 */
export async function renderFastFrames({ spec, styles, timeline, narrationTimings, captions, from, to, dir, scale = 1, publicDir, renderer, env = process.env }) {
  const { frameHtml } = await loadFastEngine(env);
  const r = renderer ?? (await fastRenderer(spec, { publicDir }));
  const digits = String(timeline.totalFrames - 1).length;
  const files = [];
  for (let f = from; f < to; f++) {
    const html = frameHtml({ spec, styles, timeline, frame: f, captions, narrationTimings });
    const png = await r.render(html, { width: Math.round(timeline.width * scale), height: Math.round(timeline.height * scale), devicePixelRatio: scale, format: 'png', images: imagesIn(html, publicDir), lang: spec.language });
    const file = path.join(dir, `element-${String(f).padStart(digits, '0')}.png`);
    await fsp.writeFile(file, png);
    files.push(file);
  }
  return files;
}

/** Changes whenever the engine's code or Takumi changes, so cached fast scenes are redrawn. */
export function fastEngineVersion() {
  const takumi = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'node_modules', '@takumi-rs', 'core', 'package.json'), 'utf8')).version;
  return `${takumi}:${engineHash()}`;
}

/** One frame as a JPEG (the cover image). */
export async function fastStill({ spec, styles, timeline, narrationTimings, captions, frame, out, scale = 1, publicDir, renderer, env = process.env }) {
  const { frameHtml } = await loadFastEngine(env);
  const html = frameHtml({ spec, styles, timeline, frame, captions, narrationTimings });
  const jpg = await renderer.render(html, { width: Math.round(timeline.width * scale), height: Math.round(timeline.height * scale), devicePixelRatio: scale, format: 'jpeg', quality: 85, images: imagesIn(html, publicDir), lang: spec.language });
  await fsp.writeFile(out, jpg);
  return out;
}

/** The key frames side by side on one image, laid out like the browser engine's strip. */
export async function fastStrip({ spec, styles, timeline, narrationTimings, captions, frames, out, publicDir, renderer, env = process.env }) {
  const { frameHtml } = await loadFastEngine(env);
  const SCALE = 0.25;
  const GAP = 8;
  const cols = Math.min(frames.length, timeline.width > timeline.height ? 4 : 6);
  const rows = Math.ceil(frames.length / cols);
  const cw = Math.round(timeline.width * SCALE);
  const ch = Math.round(timeline.height * SCALE);
  const even = (n) => n + (n % 2);
  const width = even(cols * cw + (cols + 1) * GAP);
  const height = even(rows * ch + (rows + 1) * GAP);
  const images = [];
  const cells = [];
  for (const [i, f] of frames.entries()) {
    const html = frameHtml({ spec, styles, timeline, frame: f, captions, narrationTimings });
    const png = await renderer.render(html, { width: cw, height: ch, devicePixelRatio: SCALE, format: 'png', images: imagesIn(html, publicDir), lang: spec.language });
    images.push({ src: `/strip/${i}.png`, data: png });
    cells.push(`<img src="/strip/${i}.png" style="position:absolute;left:${GAP + (i % cols) * (cw + GAP)}px;top:${GAP + Math.floor(i / cols) * (ch + GAP)}px;width:${cw}px;height:${ch}px" />`);
  }
  const sheet = `<div style="position:relative;width:${width}px;height:${height}px;background:#ffffff;display:flex">${cells.join('')}</div>`;
  await fsp.writeFile(out, await renderer.render(sheet, { width, height, format: 'png', images }));
  return out;
}

/**
 * Draw frames [from, to) and encode them straight into an MP4, with no image files in
 * between: raw pixels go from Takumi into FFmpeg's input.
 */
export async function renderFastChunk({ spec, styles, timeline, narrationTimings, captions, from, to, out, scale = 1, publicDir, renderer, quality, threads = 1, env = process.env }) {
  const { frameHtml } = await loadFastEngine(env);
  const { ffmpegCommand } = await import('./ffmpeg.mjs');
  const { spawn } = await import('node:child_process');
  const width = Math.round(timeline.width * scale);
  const height = Math.round(timeline.height * scale);
  const { exe, env: fenv, cwd } = ffmpegCommand();
  const child = spawn(exe, [
    '-hide_banner', '-loglevel', 'error', '-y', '-f', 'avi', '-i', 'pipe:0',
    '-frames:v', String(to - from), '-c:v', 'libx264', '-preset', quality.x264Preset, '-crf', String(quality.crf),
    '-pix_fmt', 'yuv420p', '-threads', String(threads), '-movflags', '+faststart', out,
  ], { env: fenv, cwd, stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => (stderr += d));
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (exit ${code}): ${stderr.trim().split('\n').slice(-3).join(' ')}`))));
  });
  const write = (buf) => new Promise((resolve, reject) => (child.stdin.write(buf, (err) => (err ? reject(err) : resolve()))));
  const { aviHeader, frameHeader } = await import('./avi.mjs');
  try {
    await write(aviHeader(width, height, timeline.fps, to - from));
    for (let f = from; f < to; f++) {
      const html = frameHtml({ spec, styles, timeline, frame: f, captions, narrationTimings });
      const raw = await renderer.render(html, { width, height, devicePixelRatio: scale, format: 'raw', images: imagesIn(html, publicDir), lang: spec.language });
      if (raw.length !== width * height * 4) throw new Error(`the fast engine drew ${raw.length} bytes for a ${width}x${height} frame`);
      await write(frameHeader(raw.length));
      await write(raw);
    }
  } finally {
    child.stdin.end();
  }
  await done;
  return out;
}
