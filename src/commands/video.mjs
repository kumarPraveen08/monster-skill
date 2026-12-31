// validate, render, preview and still: the same steps the skill runs.
import path from 'node:path';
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

export async function render(positional, flags, { log = console.log, preview = false } = {}) {
  const { renderSpec } = await import('../render/render.mjs');
  const file = specArg(positional, preview ? 'preview' : 'render');
  const formats = String(flags.format ?? 'mp4').split(',').map((f) => f.trim().toLowerCase());
  for (const f of formats) if (!['mp4', 'webm', 'gif'].includes(f)) throw new Error(`Unknown format "${f}"; use mp4, webm or gif`);
  const res = await renderSpec(loadSpecFile(file), {
    baseDir: path.dirname(file),
    out: flags.out ? path.resolve(flags.out) : undefined,
    formats: formats.includes('mp4') ? formats : ['mp4', ...formats],
    draft: preview || Boolean(flags.draft),
    strip: preview || Boolean(flags.strip),
    workers: flags.workers ? Number(flags.workers) : undefined,
    gl: flags.gl,
    silent: Boolean(flags.silent),
    log: flags.json ? () => {} : log,
  });
  if (flags.json) log(JSON.stringify(res, null, 2));
  else {
    log(`Done in ${(res.elapsedMs / 1000).toFixed(1)}s: ${res.output} (${res.width}x${res.height}, ${res.seconds.toFixed(1)}s)`);
    for (const [k, v] of Object.entries(res.outputs)) if (k !== 'mp4') log(`  ${k}: ${v}`);
    log(`  cover: ${res.cover}`);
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
