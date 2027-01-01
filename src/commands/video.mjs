// validate, render, preview and still: the same steps the skill runs.
import fs from 'node:fs';
import path from 'node:path';
import { starterSpec } from '../spec/starter.mjs';
import { loadSpecFile, validateSpec } from '../spec/validate.mjs';

function specArg(positional, command) {
  const file = positional[1];
  if (!file) throw new Error(`Usage: monster ${command} <spec.json>`);
  return path.resolve(file);
}

export function validate(positional, flags, { log = console.log } = {}) {
  const file = specArg(positional, 'validate');
  const r = validateSpec(loadSpecFile(file), { baseDir: path.dirname(file) });
  if (flags.json) log(JSON.stringify(r, null, 2));
  else {
    for (const e of r.errors) log(`  !! ${e.message}`);
    for (const w of r.warnings) log(`  note: ${w}`);
    log(r.ok ? 'The spec is valid.' : `${r.errors.length} problem${r.errors.length === 1 ? '' : 's'} to fix.`);
  }
  return r;
}

/**
 * --scenes=a,b keeps only those scenes (in spec order) and --aspect=9:16 changes the shape:
 * together they make a Short from part of a longer video.
 */
export function pickScenes(spec, flags = {}) {
  let out = spec;
  if (flags.scenes) {
    const ids = String(flags.scenes).split(',').map((s) => s.trim()).filter(Boolean);
    const missing = ids.filter((id) => !spec.scenes.some((s) => s.id === id));
    if (missing.length) throw new Error(`No scene called ${missing.map((m) => `"${m}"`).join(', ')}. Scenes: ${spec.scenes.map((s) => s.id).join(', ')}`);
    out = { ...out, scenes: spec.scenes.filter((s) => ids.includes(s.id)) };
  }
  if (flags.aspect) {
    if (!['9:16', '16:9', '1:1', '4:5'].includes(flags.aspect)) throw new Error('--aspect must be 9:16, 16:9, 1:1 or 4:5');
    const canvas = { ...out.canvas, aspect: flags.aspect };
    delete canvas.width;
    delete canvas.height;
    if (flags.aspect === '9:16' && (!canvas.safeArea || canvas.safeArea === 'generic')) canvas.safeArea = 'shorts';
    if (flags.aspect !== '9:16' && ['shorts', 'reels', 'tiktok'].includes(canvas.safeArea)) canvas.safeArea = 'generic';
    out = { ...out, canvas };
  }
  return out;
}

export async function render(positional, flags, { log = console.log, preview = false } = {}) {
  const { renderSpec } = await import('../render/render.mjs');
  const file = specArg(positional, preview ? 'preview' : 'render');
  const formats = String(flags.format ?? 'mp4').split(',').map((f) => f.trim().toLowerCase());
  for (const f of formats) if (!['mp4', 'webm', 'gif'].includes(f)) throw new Error(`Unknown format "${f}"; use mp4, webm or gif`);
  if (flags.engine && !['fast', 'browser'].includes(flags.engine)) throw new Error('--engine must be fast or browser');
  const res = await renderSpec(pickScenes(loadSpecFile(file), flags), {
    baseDir: path.dirname(file),
    out: flags.out ? path.resolve(flags.out) : undefined,
    formats: formats.includes('mp4') ? formats : ['mp4', ...formats],
    draft: preview || Boolean(flags.draft),
    strip: preview || Boolean(flags.strip),
    workers: flags.workers ? Number(flags.workers) : undefined,
    gl: flags.gl,
    engine: flags.engine,
    silent: Boolean(flags.silent),
    log: flags.json ? () => {} : log,
  });
  if (flags.json) log(JSON.stringify(res, null, 2));
  else {
    log(`Done in ${(res.elapsedMs / 1000).toFixed(1)}s: ${res.output} (${res.width}x${res.height}, ${res.seconds.toFixed(1)}s)`);
    for (const [k, v] of Object.entries(res.outputs)) if (k !== 'mp4') log(`  ${k}: ${v}`);
    log(`  cover: ${res.cover}`);
    if (flags.aspect === '9:16' && res.seconds > 60) log(`  note: this is ${res.seconds.toFixed(0)}s; keep a Short under 60 seconds by picking fewer scenes`);
    if (res.strip) log(`  key frames: ${res.strip} (at ${res.keyFrames.map((k) => `${k.seconds}s`).join(', ')})`);
  }
  return res;
}

export async function still(positional, flags, { log = console.log } = {}) {
  const { renderFramesTo } = await import('../render/render.mjs');
  const file = specArg(positional, 'still');
  const frames = String(flags.frame ?? '0').split(',').map(Number);
  const dir = path.resolve(flags.out ?? path.join(path.dirname(file), 'out', 'stills'));
  const files = await renderFramesTo(loadSpecFile(file), { baseDir: path.dirname(file), frames, dir, scale: flags.scale ? Number(flags.scale) : 1 });
  for (const f of files) log(f);
  return files;
}

/** monster new "text" [--style=id] [--language=hi] [--aspect=9:16] [--out=videos/name.json] */
export function newSpec(positional, flags, { log = console.log, env = process.env } = {}) {
  const text = flags.text ?? positional.slice(1).join(' ');
  const spec = starterSpec(text, { style: flags.style, language: flags.language, aspect: flags.aspect, title: flags.title, env });
  const slug = spec.title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'video';
  const out = path.resolve(flags.out ?? path.join('videos', `${slug}.json`));
  if (fs.existsSync(out) && !flags.force) throw new Error(`${out} already exists. Add --force to replace it, or pick another --out.`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(spec, null, 2)}\n`);
  log(`Wrote ${out}: ${spec.scenes.length} scene${spec.scenes.length === 1 ? '' : 's'} in ${spec.defaults.style}, ${spec.language === 'hi' ? 'Hindi' : 'English'} narration with captions.`);
  return out;
}
