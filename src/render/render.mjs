// Spec in, video out: validate, plan segments, reuse cached ones, render the
// rest in parallel through Remotion, join them with FFmpeg, then write the
// extra formats, a cover image and (for drafts) a strip of key frames.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { renderFrames, renderMedia, renderStill } from '@remotion/renderer';
import { layout } from '../lib/paths.mjs';
import { validateSpec } from '../spec/validate.mjs';
import { resolvePlaces } from '../spec/places.mjs';
import { resolveTimeline } from '../../engine/lib/timeline.js';
import { stageAssets } from './assets.mjs';
import { composition, getBundle, RENDER_TIMEOUT, startBrowser } from './engine.mjs';
import { runFfmpeg } from './ffmpeg.mjs';
import { fastEngineVersion, fastRenderer, fastSegments, fastStill, fastStrip, renderFastChunk } from './fast.mjs';
import { prepareAudio, captionCues, toSrt, toVtt } from '../audio/narrate.mjs';
import { stylesForSpec } from '../styles/catalog.mjs';
import { applyStyles, brandStyles, sceneStyle } from '../../engine/lib/style.js';

/**
 * The browser's graphics backend. 2D-only videos use SwiftShader, which gave
 * identical frames in every run; videos with 3D need WebGL, so they use ANGLE
 * on SwiftShader ("swangle"), or the graphics card when MONSTER_GL=angle.
 */
export function pickGl(spec, { gl, env = process.env, styles = {} } = {}) {
  if (gl) return gl;
  if (env.MONSTER_GL) return env.MONSTER_GL;
  const mapView = (l) => l.view ?? (Object.values(styles).find((st) => st.family === 'map-route')?.options?.view ?? '2d');
  const has3d =
    Object.values(styles).some((st) => st.kind === '3d') ||
    spec.scenes.some((s) => (s.layers ?? []).some((l) => l.type === 'model3d' || (l.type === 'map' && mapView(l) === '3d')));
  return has3d ? 'swangle' : 'swiftshader';
}

export function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** Quality settings: a draft is a third of the size with fast encoding. */
export function qualityFor(timeline, draft) {
  if (!draft) return { name: 'final', scale: 1, x264Preset: 'medium', crf: 18 };
  const even = (s) => Number.isInteger(timeline.width * s / 2) && Number.isInteger(timeline.height * s / 2);
  const scale = [1 / 3, 0.5, 1].find(even);
  return { name: 'draft', scale, x264Preset: 'ultrafast', crf: 30 };
}

/**
 * One cache key per segment. A segment's frames depend on its scene, the
 * transition into it, and, during the outgoing transition, the next scene.
 */
export function segmentKeys(spec, timeline, { engine, quality, assetHashes = {}, captions = [], styles = {} }) {
  const brand = spec.brand ? { ...spec.brand, logoSha: assetHashes[spec.brand.logo] ?? null, fontSha: assetHashes[spec.brand.font?.src] ?? null } : null;
  const common = { engine, quality, brand, canvas: spec.canvas, defaults: spec.defaults ?? null, language: spec.language ?? null, fps: timeline.fps, w: timeline.width, h: timeline.height };
  const assetsOf = (scene) => Object.fromEntries((scene?.layers ?? []).filter((l) => l.src).map((l) => [l.src, assetHashes[l.src] ?? null]));
  const cues = captions.length ? captionCues(captions) : [];
  return timeline.segments.map((seg, i) => {
    const s = timeline.scenes[i];
    const from = seg.from / timeline.fps;
    const to = seg.to / timeline.fps;
    const shownCues = cues.filter((c) => c.start < to && c.end + 0.15 > from).map((c) => c.words.map((w) => [w.text, w.start, w.end]));
    const next = seg.outgoingFrames > 0 ? spec.scenes[i + 1] : null;
    const parts = {
      ...common,
      scene: spec.scenes[i],
      frames: s.frames,
      incoming: seg.incomingFrames,
      prevTransition: i > 0 ? timeline.scenes[i - 1].transition : null,
      transition: s.transition,
      next,
      nextFrames: next ? timeline.scenes[i + 1].frames : null,
      assets: { ...assetsOf(spec.scenes[i]), ...assetsOf(next) },
      captions: shownCues.length ? { cues: shownCues, cfg: spec.audio?.captions ?? null, start: from } : null,
      style: sceneStyle(spec, spec.scenes[i], styles),
      nextStyle: next ? sceneStyle(spec, next, styles) : null,
    };
    return crypto.createHash('sha256').update(stableStringify(parts)).digest('hex').slice(0, 32);
  });
}

/**
 * Each lane's browser loads the composition from a local server. While several lanes
 * start at once, that connection can drop (seen on Windows as ERR_SOCKET_NOT_CONNECTED).
 * A network error like that gets one more try; any other error fails at once.
 */
export async function withNetworkRetry(fn) {
  try {
    return await fn();
  } catch (err) {
    if (!/net::ERR_|ECONNRESET|ECONNREFUSED|socket hang up/i.test(err?.message ?? '')) throw err;
    return fn();
  }
}

async function pool(items, size, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async (_, lane) => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i, lane);
    }
  });
  await Promise.all(workers);
  return results;
}

function concatList(files) {
  return files.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n');
}

async function writeExtras(mp4, formats, base, width) {
  const out = {};
  if (formats.includes('webm')) {
    out.webm = `${base}.webm`;
    await runFfmpeg(['-y', '-i', mp4, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '33', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-c:a', 'libopus', out.webm]);
  }
  if (formats.includes('gif')) {
    out.gif = `${base}.gif`;
    await runFfmpeg(['-y', '-i', mp4, '-r', '15', '-filter_complex', `scale=${Math.min(540, width) - (Math.min(540, width) % 2)}:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, '-loop', '0', out.gif]);
  }
  return out;
}

/** Frames worth looking at: each scene once its entrances have played, plus the last frame. */
export function keyFrames(timeline) {
  const frames = timeline.scenes.map((s) => s.start + Math.min(s.frames - 1, Math.round(s.frames * 0.6)));
  frames.push(timeline.totalFrames - 1);
  return [...new Set(frames)].sort((a, b) => a - b);
}

/**
 * Render a spec. Options: out (path, default next to the spec), formats
 * (['mp4'] plus 'webm', 'gif'), draft, strip, workers, env, log.
 */
export async function renderSpec(inputSpec, options = {}) {
  let spec = inputSpec;
  const { baseDir = process.cwd(), out, formats = ['mp4'], draft = false, workers, env = process.env, log = () => {} } = options;
  let narrationTimings = options.narrationTimings ?? {};
  const started = Date.now();
  const check = validateSpec(spec, { baseDir });
  if (!check.ok) {
    const err = new Error(`The spec has ${check.errors.length} problem${check.errors.length === 1 ? '' : 's'}:\n${check.errors.map((e) => `  - ${e.message}`).join('\n')}`);
    err.errors = check.errors;
    throw err;
  }
  for (const w of check.warnings) log(`Note: ${w}`);
  spec = resolvePlaces(spec).spec;

  // Styles load on demand from the catalog, checked by hash; they can set transitions, so apply them first.
  const styles = brandStyles(stylesForSpec(spec), spec.brand);
  spec = applyStyles(spec, styles);
  const prepared = await prepareAudio(spec, { env, log, silent: options.silent });
  for (const w of prepared.warnings) log(`Note: ${w}`);
  narrationTimings = { ...prepared.narrationTimings, ...narrationTimings };
  const captions = prepared.captions;
  const hasAudio = prepared.audio.voice.length + prepared.audio.music.length + prepared.audio.sfx.length > 0;
  // A draft plays at full speed but renders half the frames (15 fps) at a third of the size.
  if (draft && (spec.canvas.fps ?? 30) > 15) spec = { ...spec, canvas: { ...spec.canvas, fps: 15 } };
  const timeline = resolveTimeline(spec, { narrationTimings });
  const quality = qualityFor(timeline, draft);
  const { serveUrl, version } = await getBundle({ env, log });
  const { spec: staged, assetHashes, audio } = await stageAssets(spec, { baseDir, serveUrl, audio: prepared.audio });
  audio.total = timeline.seconds;
  const inputProps = { spec: staged, styles, narrationTimings, audio, captions, silent: true };
  // With engine "fast", 2D scenes are drawn without a browser; the rest still use it.
  const fast = options.engine === 'fast' ? fastSegments(spec, timeline, styles) : timeline.segments.map(() => false);
  const browserKeys = segmentKeys(spec, timeline, { engine: `${version}:${pickGl(spec, { gl: options.gl, env, styles })}`, quality, assetHashes, captions, styles });
  const fastKeys = fast.some(Boolean) ? segmentKeys(spec, timeline, { engine: `fast:${fastEngineVersion()}`, quality, assetHashes, captions, styles }) : [];
  const keys = browserKeys.map((k, i) => (fast[i] ? fastKeys[i] : k));
  const publicDir = path.join(serveUrl, 'public');
  const cacheDir = options.sceneCacheDir ?? path.join(layout(env).cache, 'scenes');
  await fsp.mkdir(cacheDir, { recursive: true });
  const segFile = (k) => path.join(cacheDir, `${k}.mp4`);

  const outBase = (out ?? path.join(baseDir, 'out', `${(spec.title ?? 'video').replace(/[^\w-]+/g, '-').toLowerCase() || 'video'}${draft ? '-draft' : ''}.mp4`)).replace(/\.(mp4|webm|gif)$/i, '');
  await fsp.mkdir(path.dirname(outBase), { recursive: true });

  const gl = pickGl(spec, { gl: options.gl, env, styles });
  // The browser starts only when something needs it (every scene, unless the fast engine draws it).
  let browserStart = null;
  const browserParts = async () => {
    browserStart ??= (async () => {
      const b = await startBrowser({ env, gl });
      const comp = await composition({ serveUrl, inputProps, browser: b.browser, executable: b.executable, chromiumOptions: b.chromiumOptions });
      return { ...b, comp };
    })();
    return browserStart;
  };
  let renderer = null;
  const fastDraw = async () => (renderer ??= await fastRenderer(staged, { publicDir }));
  try {
    // Each scene's segment is cut into short chunks. Every chunk is rendered by one browser tab
    // in frame order with one encoder thread, which keeps the output identical from run to run;
    // the speed comes from rendering many chunks side by side.
    const chunkFrames = Math.max(1, Math.round(timeline.fps * (options.chunkSeconds ?? 2)));
    const chunks = timeline.segments.flatMap((seg) => {
      const list = [];
      for (let a = seg.from; a < seg.to; a += chunkFrames) {
        const b = Math.min(seg.to, a + chunkFrames);
        list.push({ seg, from: a, to: b, key: `${keys[seg.index]}-${a - seg.from}-${b - seg.from}` });
      }
      return list;
    });
    const todo = chunks.filter((c) => !fs.existsSync(segFile(c.key)));
    const cores = os.availableParallelism?.() ?? os.cpus().length;
    const lanes = Math.max(1, Math.min(workers ?? cores, todo.length || 1));
    const freshScenes = new Set(todo.map((c) => c.seg.index));
    log(`${timeline.segments.length} scene${timeline.segments.length === 1 ? '' : 's'}, ${timeline.seconds.toFixed(1)}s at ${Math.round(timeline.width * quality.scale)}x${Math.round(timeline.height * quality.scale)} ${timeline.fps} fps (${quality.name}); ${freshScenes.size} to render, ${timeline.segments.length - freshScenes.size} from cache`);
    const done = new Map();
    // Each lane gets its own browser, so tabs never share raster or font caches.
    const laneBrowsers = [];
    const laneBrowser = async (lane) => {
      if (lane === 0) return (await browserParts()).browser;
      laneBrowsers[lane] ??= startBrowser({ env, gl }).then((b) => b.browser);
      return laneBrowsers[lane];
    };
    await pool(todo, lanes, async (chunk, _i, lane) => {
      const tmp = path.join(cacheDir, `${chunk.key}.part-${process.pid}.mp4`);
      if (fast[chunk.seg.index]) {
        // The fast engine sends raw frames straight into the encoder.
        try {
          await renderFastChunk({ spec: staged, styles, timeline, narrationTimings, captions, from: chunk.from, to: chunk.to, out: tmp, scale: quality.scale, publicDir, renderer: await fastDraw(), quality, threads: options.encoderThreads ?? 1, env });
        } catch (err) {
          await fsp.rm(tmp, { force: true });
          throw new Error(`Scene ${chunk.seg.index + 1} ("${chunk.seg.sceneId}") failed to render: ${err.message}`, { cause: err });
        }
        await fsp.rename(tmp, segFile(chunk.key));
        done.set(chunk.seg.index, (done.get(chunk.seg.index) ?? 0) + 1);
        if (done.get(chunk.seg.index) === todo.filter((c) => c.seg.index === chunk.seg.index).length) log(`  rendered scene ${chunk.seg.index + 1} ("${chunk.seg.sceneId}")`);
        return;
      }
      const framesDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'monster-frames-'));
      try {
        // Frames come out of the browser as lossless PNG files, then FFmpeg encodes them.
        const laneB = await laneBrowser(lane);
        const { comp, executable, chromiumOptions } = await browserParts();
        await withNetworkRetry(() =>
          renderFrames({
            composition: comp, serveUrl, inputProps, outputDir: framesDir, imageFormat: 'png', scale: quality.scale,
            frameRange: [chunk.from, chunk.to - 1], concurrency: 1, puppeteerInstance: laneB, browserExecutable: executable,
            chromiumOptions, onStart: () => {}, onFrameUpdate: () => {}, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT,
          }),
        );
        const files = fs.readdirSync(framesDir).filter((f) => f.endsWith('.png')).sort();
        const digits = files[0].match(/(\d+)\.png$/)[1].length;
        const prefix = files[0].slice(0, -(digits + 4));
        await runFfmpeg([
          '-y', '-framerate', String(timeline.fps), '-start_number', String(chunk.from), '-i', path.join(framesDir, `${prefix}%0${digits}d.png`),
          '-frames:v', String(chunk.to - chunk.from), '-c:v', 'libx264', '-preset', quality.x264Preset, '-crf', String(quality.crf),
          '-pix_fmt', 'yuv420p', '-threads', String(options.encoderThreads ?? 1), '-movflags', '+faststart', tmp,
        ]);
      } catch (err) {
        await fsp.rm(tmp, { force: true });
        throw new Error(`Scene ${chunk.seg.index + 1} ("${chunk.seg.sceneId}") failed to render: ${err.message}`, { cause: err });
      } finally {
        await fsp.rm(framesDir, { recursive: true, force: true });
      }
      await fsp.rename(tmp, segFile(chunk.key));
      done.set(chunk.seg.index, (done.get(chunk.seg.index) ?? 0) + 1);
      if (done.get(chunk.seg.index) === todo.filter((c) => c.seg.index === chunk.seg.index).length) log(`  rendered scene ${chunk.seg.index + 1} ("${chunk.seg.sceneId}")`);
    }).finally(async () => {
      for (const b of laneBrowsers) if (b) await (await b).close({ silent: true }).catch(() => {});
    });

    const mp4 = `${outBase}.mp4`;
    const list = `${outBase}.segments.txt`;
    await fsp.writeFile(list, concatList(chunks.map((c) => segFile(c.key))));
    if (!hasAudio) {
      await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', mp4]);
    } else {
      // Voice, music and effects are mixed by Remotion from the same composition, then laid under the video.
      const wav = `${outBase}.audio.wav`;
      const audioProps = { ...inputProps, silent: false };
      const { browser, executable, chromiumOptions } = await browserParts();
      const audioComp = await composition({ serveUrl, inputProps: audioProps, browser, executable, chromiumOptions });
      await renderMedia({ composition: audioComp, serveUrl, codec: 'wav', inputProps: audioProps, outputLocation: wav, puppeteerInstance: browser, browserExecutable: executable, chromiumOptions, overwrite: true, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT });
      await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', list, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4]);
      await fsp.rm(wav, { force: true });
    }
    await fsp.rm(list, { force: true });

    const captionFiles = {};
    const wanted = spec.audio?.captions?.files ?? ['srt', 'vtt'];
    if (captions.length && spec.audio?.captions?.enabled !== false) {
      const cues = captionCues(captions);
      if (wanted.includes('srt')) await fsp.writeFile((captionFiles.srt = `${outBase}.srt`), toSrt(cues), 'utf8');
      if (wanted.includes('vtt')) await fsp.writeFile((captionFiles.vtt = `${outBase}.vtt`), toVtt(cues), 'utf8');
    }
    const extras = await writeExtras(mp4, formats, outBase, Math.round(timeline.width * quality.scale));

    const cover = `${outBase}.cover.jpg`;
    const coverFrame = keyFrames(timeline)[0];
    const allFast = fast.every(Boolean);
    let strip = null;
    if (allFast) {
      // Cover and strip drawn by the fast engine too, so no browser starts at all.
      await fastStill({ spec: staged, styles, timeline, narrationTimings, captions, frame: coverFrame, out: cover, scale: quality.scale, publicDir, renderer: await fastDraw(), env });
      if (options.strip ?? draft) await fastStrip({ spec: staged, styles, timeline, narrationTimings, captions, frames: keyFrames(timeline), out: (strip = `${outBase}.strip.png`), publicDir, renderer: await fastDraw(), env });
    } else {
      const { browser, comp, executable, chromiumOptions } = await browserParts();
      await renderStill({ composition: comp, serveUrl, inputProps, frame: coverFrame, output: cover, imageFormat: 'jpeg', jpegQuality: 85, scale: quality.scale, puppeteerInstance: browser, browserExecutable: executable, chromiumOptions, overwrite: true, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT });
      if (options.strip ?? draft) {
        strip = `${outBase}.strip.png`;
        const stripProps = { spec: staged, styles, frames: keyFrames(timeline), narrationTimings, captions };
        const stripComp = await composition({ serveUrl, inputProps: stripProps, browser, executable, chromiumOptions, id: 'MonsterStrip' });
        await renderStill({ composition: stripComp, serveUrl, inputProps: stripProps, frame: 0, output: strip, imageFormat: 'png', puppeteerInstance: browser, browserExecutable: executable, chromiumOptions, overwrite: true, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT });
      }
    }

    return {
      output: mp4,
      outputs: { mp4, ...extras },
      captions: captionFiles,
      narration: prepared.audio.voice.map((v) => ({ id: v.id, start: +v.start.toFixed(2), seconds: v.duration ? +v.duration.toFixed(2) : null })),
      cover,
      strip,
      keyFrames: strip ? keyFrames(timeline).map((f) => ({ frame: f, seconds: +(f / timeline.fps).toFixed(2) })) : undefined,
      width: Math.round(timeline.width * quality.scale),
      height: Math.round(timeline.height * quality.scale),
      fps: timeline.fps,
      frames: timeline.totalFrames,
      seconds: timeline.seconds,
      segments: timeline.segments.map((s, i) => ({ sceneId: s.sceneId, key: keys[i], cached: !freshScenes.has(i), engine: fast[i] ? 'fast' : 'browser' })),
      browserStarted: browserStart !== null,
      warnings: [...check.warnings, ...prepared.warnings],
      elapsedMs: Date.now() - started,
    };
  } finally {
    if (browserStart) await (await browserStart.catch(() => null))?.browser.close({ silent: true }).catch(() => {});
  }
}

/** Render single frames as PNG files (used by tests and the still command). */
export async function renderFramesTo(inputSpec, { baseDir = process.cwd(), frames, dir, env = process.env, scale = 1, sequence = false, narrationTimings = {}, gl, silent = false }) {
  let spec = resolvePlaces(inputSpec).spec;
  const { serveUrl } = await getBundle({ env });
  const styles = brandStyles(stylesForSpec(spec), spec.brand);
  spec = applyStyles(spec, styles);
  const prepared = await prepareAudio(spec, { env, silent });
  const timings = { ...prepared.narrationTimings, ...narrationTimings };
  const { spec: staged } = await stageAssets(spec, { baseDir, serveUrl });
  const inputProps = { spec: staged, styles, narrationTimings: timings, captions: prepared.captions, silent: true };
  const { browser, executable, chromiumOptions } = await startBrowser({ env, gl: pickGl(spec, { gl, env, styles }) });
  try {
    const comp = await composition({ serveUrl, inputProps, browser, executable, chromiumOptions });
    await fsp.mkdir(dir, { recursive: true });
    if (sequence) {
      await renderFrames({ composition: comp, serveUrl, inputProps, outputDir: dir, imageFormat: 'png', scale, puppeteerInstance: browser, browserExecutable: executable, chromiumOptions, onStart: () => {}, onFrameUpdate: () => {}, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT, frameRange: frames ? [Math.min(...frames), Math.max(...frames)] : null });
      return fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(dir, f));
    }
    const files = [];
    for (const f of frames) {
      const file = path.join(dir, `still-${f}.png`);
      await renderStill({ composition: comp, serveUrl, inputProps, frame: f, output: file, imageFormat: 'png', scale, puppeteerInstance: browser, browserExecutable: executable, chromiumOptions, overwrite: true, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT });
      files.push(file);
    }
    return files;
  } finally {
    await browser.close({ silent: true }).catch(() => {});
  }
}
