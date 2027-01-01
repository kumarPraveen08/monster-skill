// The no-browser engine: which scenes it takes, and a frame drawn with no browser at all.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { resolveTimeline } from '../engine/lib/timeline.js';
import { applyStyles, brandStyles } from '../engine/lib/style.js';
import { browserOnlyReason, fastSegments, renderFastFrames } from '../src/render/fast.mjs';
import { transitionStyles } from '../engine/fast/transitions.js';
import { stylesForSpec } from '../src/styles/catalog.mjs';

const prep = (raw) => {
  const styles = brandStyles(stylesForSpec(raw), raw.brand);
  const spec = applyStyles(raw, styles);
  return { spec, styles, timeline: resolveTimeline(spec) };
};
const text = (id, t) => ({ id, duration: 2, layers: [{ id: `${id}-t`, type: 'text', text: t }] });

test('2D scenes go to the fast engine; 3D, clips and web pictures stay with the browser', () => {
  const raw = {
    version: 1,
    canvas: { aspect: '16:9' },
    defaults: { transition: { type: 'fade', duration: 0.5 } },
    scenes: [
      text('a', 'One'),
      text('b', 'Two'),
      { id: 'c', duration: 2, layers: [{ id: 'm', type: 'model3d', primitive: 'box' }] },
      { id: 'd', duration: 2, layers: [{ id: 'v', type: 'video', src: 'clip.mp4' }] },
      { id: 'e', duration: 2, layers: [{ id: 'i', type: 'image', src: 'https://example.com/a.png' }] },
      { id: 'f', duration: 2, style: 'voxel-build', layers: [{ id: 't', type: 'text', text: 'x' }] },
    ],
  };
  const { spec, styles, timeline } = prep(raw);
  assert.equal(browserOnlyReason(spec, spec.scenes[0], styles), null);
  assert.match(browserOnlyReason(spec, spec.scenes[2], styles), /3D model/);
  assert.match(browserOnlyReason(spec, spec.scenes[3], styles), /video clip/);
  assert.match(browserOnlyReason(spec, spec.scenes[4], styles), /from the web/);
  assert.match(browserOnlyReason(spec, spec.scenes[5], styles), /3D/);
  // Scene b leads into the 3D scene c, so its outgoing transition needs the browser too.
  assert.deepEqual(fastSegments(spec, timeline, styles), [true, false, false, false, false, false]);
});

test('transitions have a look for every type, settled at both ends', () => {
  for (const type of ['fade', 'slide-left', 'slide-right', 'slide-up', 'slide-down', 'wipe', 'zoom']) {
    const [, start] = transitionStyles(type, 0);
    const [, end] = transitionStyles(type, 1);
    assert.ok(start && end, type);
    if (end.opacity !== undefined) assert.equal(end.opacity, 1);
    if (end.transform) assert.match(end.transform, /\((0|1)(%)?\)|\(0%\)/);
  }
});

test('a frame is drawn with no browser, at the size asked', async () => {
  const { spec, styles, timeline } = prep({ version: 1, canvas: { aspect: '16:9' }, scenes: [text('a', 'Drawn without a browser'), text('b', 'नमस्ते')] });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-fast-'));
  const files = await renderFastFrames({ spec, styles, timeline, narrationTimings: {}, captions: [], from: 20, to: 22, dir, scale: 0.25, publicDir: dir });
  assert.equal(files.length, 2);
  const png = fs.readFileSync(files[0]);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 480);
  assert.equal(png.readUInt32BE(20), 270);
  const hindi = await renderFastFrames({ spec, styles, timeline, narrationTimings: {}, captions: [], from: 80, to: 81, dir, scale: 0.25, publicDir: dir });
  assert.ok(fs.statSync(hindi[0]).size > 500);
});
