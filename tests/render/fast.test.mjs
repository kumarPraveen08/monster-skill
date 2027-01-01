// The no-browser engine against the browser engine: same frames within a small
// difference, whole videos with no browser, and mixed videos that use both.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadSpecFile } from '../../src/spec/validate.mjs';
import { REPO_ROOT } from '../../src/lib/paths.mjs';
import { renderFramesTo, renderSpec } from '../../src/render/render.mjs';
import { renderFastFrames } from '../../src/render/fast.mjs';
import { runFfmpeg } from '../../src/render/ffmpeg.mjs';
import { readCatalog, stylesForSpec } from '../../src/styles/catalog.mjs';
import { applyStyles, brandStyles } from '../../engine/lib/style.js';
import { resolveTimeline } from '../../engine/lib/timeline.js';
import { browserMissing, frameDifference, probe } from './helpers.mjs';

const skip = browserMissing();
process.env.MONSTER_VOICE_PROVIDER ??= 'tone';
const EXAMPLES = path.join(REPO_ROOT, 'spec', 'examples');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'monster-fastr-'));
// The two engines draw text and curves with different libraries, so frames match closely, not exactly.
const NEAR = { mean: 1.5, over: 0.01 };

async function rgb(file) {
  const out = file.replace(/\.png$/, '.rgb.png');
  await runFfmpeg(['-y', '-i', file, '-pix_fmt', 'rgb24', out]);
  return out;
}

test('every 2D style looks nearly the same from the fast engine and the browser', { skip }, async () => {
  for (const s of readCatalog().styles.filter((x) => x.kind === '2d')) {
    const raw = { version: 1, title: s.id, canvas: { aspect: '16:9' }, defaults: { style: s.id }, scenes: [{ id: 'a', duration: 3, layers: [{ id: 't', type: 'text', text: 'Three small habits' }, { id: 'c', type: 'character', say: 'Hello!' }] }] };
    const styles = brandStyles(stylesForSpec(raw), raw.brand);
    const spec = applyStyles(raw, styles);
    const dir = tmp();
    const [f] = await renderFastFrames({ spec, styles, timeline: resolveTimeline(spec), narrationTimings: {}, captions: [], from: 45, to: 46, dir, scale: 0.5, publicDir: dir });
    const [b] = await renderFramesTo(raw, { frames: [45], dir, scale: 0.5, silent: true });
    const d = frameDifference(await rgb(f), await rgb(b));
    assert.ok(d.mean <= NEAR.mean && d.over <= NEAR.over, `${s.id}: mean ${d.mean.toFixed(2)}, strongly changed ${(d.over * 100).toFixed(2)}%`);
  }
});

test('a 2D video renders with no browser at all, at the right size and length', { skip }, async () => {
  const dir = tmp();
  const spec = loadSpecFile(path.join(EXAMPLES, 'hello-minimal.json'));
  const res = await renderSpec(spec, { baseDir: EXAMPLES, out: path.join(dir, 'hello.mp4'), engine: 'fast', draft: true, silent: true, sceneCacheDir: path.join(dir, 'c') });
  assert.equal(res.browserStarted, false);
  assert.ok(res.segments.every((s) => s.engine === 'fast'));
  const p = await probe(res.output);
  assert.equal(p.width, res.width);
  assert.ok(Math.abs(p.duration - res.seconds) < 0.2);
  assert.ok(fs.existsSync(res.cover) && fs.existsSync(res.strip));
});

test('a video with 2D and 3D scenes uses each engine where it can', { skip }, async () => {
  const dir = tmp();
  const spec = {
    version: 1,
    canvas: { aspect: '1:1', resolution: '720p' },
    defaults: { transition: { type: 'cut' } },
    scenes: [
      { id: 'flat', duration: 1, layers: [{ id: 't', type: 'text', text: 'Flat' }] },
      { id: 'gem', duration: 1, layers: [{ id: 'g', type: 'model3d', primitive: 'icosahedron' }] },
      { id: 'flat2', duration: 1, transition: { type: 'slide-left', duration: 0.4 }, layers: [{ id: 't2', type: 'text', text: 'Slide' }] },
      { id: 'end', duration: 1, layers: [{ id: 't3', type: 'text', text: 'End' }] },
    ],
  };
  const res = await renderSpec(spec, { baseDir: dir, out: path.join(dir, 'mixed.mp4'), engine: 'fast', draft: true, silent: true, sceneCacheDir: path.join(dir, 'c') });
  assert.deepEqual(res.segments.map((s) => s.engine), ['fast', 'browser', 'fast', 'fast']);
  const p = await probe(res.output);
  assert.ok(Math.abs(p.duration - res.seconds) < 0.2);
});
