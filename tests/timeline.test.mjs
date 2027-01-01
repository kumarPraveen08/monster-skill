import assert from 'node:assert/strict';
import test from 'node:test';
import { canvasSize, resolveTimeline, safeInsets, sceneSeconds } from '../engine/lib/timeline.js';

test('aspect presets give 1080p sizes', () => {
  assert.deepEqual(canvasSize({ aspect: '9:16' }), { width: 1080, height: 1920 });
  assert.deepEqual(canvasSize({ aspect: '16:9' }), { width: 1920, height: 1080 });
  assert.deepEqual(canvasSize({ aspect: '1:1' }), { width: 1080, height: 1080 });
  assert.deepEqual(canvasSize({ aspect: '4:5' }), { width: 1080, height: 1350 });
  assert.deepEqual(canvasSize({ aspect: 'custom', width: 1280, height: 720 }), { width: 1280, height: 720 });
  assert.deepEqual(canvasSize({ aspect: '16:9', resolution: '720p' }), { width: 1280, height: 720 });
});

test('vertical-only safe areas fall back to generic on wide frames', () => {
  assert.equal(safeInsets({ aspect: '9:16', safeArea: 'tiktok' }).bottom, 0.2 * 1920);
  assert.equal(safeInsets({ aspect: '16:9', safeArea: 'tiktok' }).bottom, 0.05 * 1080);
  assert.equal(safeInsets({ aspect: '1:1', safeArea: 'none' }).left, 0);
});

test('scenes overlap by their transition and every frame is in exactly one segment', () => {
  const spec = {
    version: 1,
    canvas: { aspect: '9:16', fps: 30 },
    defaults: { transition: { type: 'fade', duration: 0.5 } },
    scenes: [
      { id: 'a', duration: 2 },
      { id: 'b', duration: 3, transition: { type: 'cut' } },
      { id: 'c', duration: 1 },
    ],
  };
  const tl = resolveTimeline(spec);
  assert.deepEqual(tl.scenes.map((s) => [s.start, s.frames, s.transition.frames]), [[0, 60, 15], [45, 90, 0], [135, 30, 0]]);
  assert.equal(tl.totalFrames, 165);
  assert.deepEqual(tl.segments.map((s) => [s.from, s.to]), [[0, 60], [60, 135], [135, 165]]);
  assert.equal(tl.segments.reduce((n, s) => n + s.frames, 0), tl.totalFrames);
});

test('fps changes frame counts, not seconds', () => {
  for (const fps of [24, 30, 60]) {
    const tl = resolveTimeline({ version: 1, canvas: { aspect: '1:1', fps }, scenes: [{ id: 'a', duration: 2 }] });
    assert.equal(tl.totalFrames, 2 * fps);
    assert.equal(tl.seconds, 2);
  }
});

test('narration-fitted scenes use timings when given, else an estimate', () => {
  const scene = { id: 'n', duration: 'fit-to-narration', narration: 'one two three four five six seven eight nine ten eleven twelve thirteen' };
  assert.equal(sceneSeconds(scene, { n: 4.2 }), 4.2);
  assert.equal(sceneSeconds(scene), 5.8);
});

test('a dropped connection to the local page server gets one more try, other errors none', async () => {
  const { withNetworkRetry } = await import('../src/render/render.mjs');
  let calls = 0;
  const flaky = async () => {
    calls++;
    if (calls === 1) throw new Error('net::ERR_SOCKET_NOT_CONNECTED at http://localhost:3001/index.html');
    return 'ok';
  };
  assert.equal(await withNetworkRetry(flaky), 'ok');
  assert.equal(calls, 2);
  calls = 0;
  await assert.rejects(withNetworkRetry(async () => { calls++; throw new Error('Spec problem'); }), /Spec problem/);
  assert.equal(calls, 1);
});
