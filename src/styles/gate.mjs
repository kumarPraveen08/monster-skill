// The style quality gate: every style file passes its schema, has a license,
// names no real brand or creator, matches its catalog entry, and renders the
// shared sample spec the same as its stored reference frames.
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../lib/paths.mjs';
import { loadSpecFile } from '../spec/validate.mjs';

export const SAMPLE = path.join(REPO_ROOT, 'spec', 'style-sample.json');
export const GOLDEN_DIR = path.join(REPO_ROOT, 'styles', 'reference');
export const GOLDEN_SCALE = 0.25;

/** One frame per scene, once its entrances have played (styles change scene lengths through transitions). */
export async function referenceFrames(styleId) {
  const { stylesForSpec } = await import('./catalog.mjs');
  const { applyStyles } = await import('../../engine/lib/style.js');
  const { resolveTimeline } = await import('../../engine/lib/timeline.js');
  const { keyFrames } = await import('../render/render.mjs');
  const spec = sampleFor(styleId);
  return keyFrames(resolveTimeline(applyStyles(spec, stylesForSpec(spec)))).slice(0, -1);
}

export function sampleFor(styleId) {
  return { ...loadSpecFile(SAMPLE), defaults: { style: styleId } };
}

export async function renderReference(styleId, dir, env = process.env) {
  const { renderFramesTo } = await import('../render/render.mjs');
  const frames = await referenceFrames(styleId);
  const files = await renderFramesTo(sampleFor(styleId), { frames, dir, scale: GOLDEN_SCALE, env, silent: true });
  return files.map((file, i) => ({ file, frame: frames[i] }));
}

/** Write reference frames for the given styles (or all) into styles/reference/<id>/. */
export async function writeReferences(ids, env = process.env) {
  for (const id of ids) {
    const dir = path.join(GOLDEN_DIR, id);
    fs.rmSync(dir, { recursive: true, force: true });
    const files = await renderReference(id, dir, env);
    for (const { file, frame } of files) fs.renameSync(file, path.join(dir, `${frame}.png`));
  }
}
