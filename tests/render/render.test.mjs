// Real renders through Remotion and the pinned browser. Run with: npm run test:render
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REPO_ROOT } from '../../src/lib/paths.mjs';
import { renderSpec, renderFramesTo } from '../../src/render/render.mjs';
import { loadSpecFile } from '../../src/spec/validate.mjs';
import { browserMissing, cutSpec, decodePng, frameDifference, frameHashes, pngSize, probe, videoFrames } from './helpers.mjs';

// 2D frames must match exactly. 3D runs on a software GPU (SwiftShader) whose threads can
// change a few pixels by a level or two from run to run, so 3D frames must match closely.
// Software 3D (SwiftShader through ANGLE) can differ by a few pixels between runs, so 3D frames
// must match closely, not exactly: a tiny mean difference and almost no strongly changed pixels.
const CLOSE = { mean: 0.5, over: 0.001 };
const close = (d) => d.mean <= CLOSE.mean && d.over <= CLOSE.over;

const skip = browserMissing();

// With MONSTER_TEST_DIFF_DIR set, a failed closeness check keeps both frames (and the videos)
// there, so CI can upload them for a look.
function keepDiff(name, a, b, videos = {}) {
  const dir = process.env.MONSTER_TEST_DIFF_DIR;
  if (!dir) return;
  const out = path.join(dir, `${name}-${Date.now()}`);
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(a, path.join(out, 'a.png'));
  fs.copyFileSync(b, path.join(out, 'b.png'));
  for (const [k, v] of Object.entries(videos)) fs.copyFileSync(v, path.join(out, `${k}${path.extname(v)}`));
}
// Narrated samples use the offline test voice, so these tests need no voice models.
process.env.MONSTER_VOICE_PROVIDER ??= 'tone';
const EXAMPLES = path.join(REPO_ROOT, 'spec', 'examples');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'monster-render-'));

test('a sample spec renders to MP4, WebM and GIF that play at the right length', { skip }, async () => {
  const dir = tmp();
  const spec = loadSpecFile(path.join(EXAMPLES, 'hello-minimal.json'));
  const res = await renderSpec(spec, { baseDir: EXAMPLES, out: path.join(dir, 'hello.mp4'), formats: ['mp4', 'webm', 'gif'], draft: true, sceneCacheDir: path.join(dir, 'cache') });
  const mp4 = await probe(res.outputs.mp4);
  const webm = await probe(res.outputs.webm);
  const gif = await probe(res.outputs.gif);
  assert.equal(mp4.codec_name, 'h264');
  assert.equal(webm.codec_name, 'vp9');
  assert.equal(gif.codec_name, 'gif');
  for (const p of [mp4, webm]) assert.ok(Math.abs(p.duration - res.seconds) < 0.05, `duration ${p.duration} vs ${res.seconds}`);
  assert.ok(Math.abs(gif.duration - res.seconds) < 0.2);
  assert.equal((await frameHashes(res.outputs.mp4)).length, res.frames);
  assert.ok(fs.statSync(res.cover).size > 1000);
  assert.ok(fs.statSync(res.strip).size > 1000);
});

test('changing one scene re-renders only the parts that show it', { skip }, async () => {
  const dir = tmp();
  const cache = path.join(dir, 'cache');
  const first = await renderSpec(cutSpec(), { out: path.join(dir, 'a.mp4'), draft: true, sceneCacheDir: cache });
  assert.deepEqual(first.segments.map((s) => s.cached), [false, false, false]);
  const again = await renderSpec(cutSpec(), { out: path.join(dir, 'b.mp4'), draft: true, sceneCacheDir: cache });
  assert.deepEqual(again.segments.map((s) => s.cached), [true, true, true]);
  const edited = cutSpec();
  edited.scenes[1].layers[0].text = 'Scene two, edited';
  const third = await renderSpec(edited, { out: path.join(dir, 'c.mp4'), draft: true, sceneCacheDir: cache });
  assert.deepEqual(third.segments.map((s) => s.cached), [true, false, true]);
  // With a transition into scene 2, the end of scene 1 shows scene 2 too, so it re-renders as well.
  const faded = cutSpec();
  faded.scenes[0].transition = { type: 'fade', duration: 0.3 };
  await renderSpec(faded, { out: path.join(dir, 'd.mp4'), draft: true, sceneCacheDir: cache });
  faded.scenes[1].layers[0].text = 'Scene two, again';
  const fourth = await renderSpec(faded, { out: path.join(dir, 'e.mp4'), draft: true, sceneCacheDir: cache });
  assert.deepEqual(fourth.segments.map((s) => s.cached), [false, false, true]);
});

test('rendering scenes in parallel gives the same frames as one worker', { skip }, async () => {
  const dir = tmp();
  const spec = loadSpecFile(path.join(EXAMPLES, 'chart-story.json'));
  const one = await renderSpec(spec, { out: path.join(dir, 'one.mp4'), draft: true, workers: 1, sceneCacheDir: path.join(dir, 'c1') });
  const many = await renderSpec(spec, { out: path.join(dir, 'many.mp4'), draft: true, workers: 4, sceneCacheDir: path.join(dir, 'c4') });
  assert.deepEqual(await frameHashes(many.output), await frameHashes(one.output));
});

test('3D scenes rendered in parallel closely match one worker', { skip }, async () => {
  const dir = tmp();
  const spec = loadSpecFile(path.join(EXAMPLES, 'low-poly-3d.json'));
  const one = await renderSpec(spec, { out: path.join(dir, 'one.mp4'), draft: true, workers: 1, sceneCacheDir: path.join(dir, 'c1') });
  const many = await renderSpec(spec, { out: path.join(dir, 'many.mp4'), draft: true, workers: 4, sceneCacheDir: path.join(dir, 'c4') });
  const [a, b] = [await videoFrames(one.output), await videoFrames(many.output)];
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) {
    const d = frameDifference(a[i], b[i]);
    if (!close(d)) keepDiff(`parallel-frame-${i}`, a[i], b[i], { one: one.output, many: many.output });
    assert.ok(close(d), `frame ${i}: mean ${d.mean.toFixed(3)}, max ${d.max}, strongly changed ${(d.over * 100).toFixed(3)}%`);
  }
});

test('the same spec renders at every aspect preset, custom sizes and frame rates', { skip }, async () => {
  const dir = tmp();
  const base = loadSpecFile(path.join(EXAMPLES, 'hello-minimal.json'));
  const cases = [
    [{ aspect: '9:16' }, 1080, 1920],
    [{ aspect: '16:9' }, 1920, 1080],
    [{ aspect: '1:1' }, 1080, 1080],
    [{ aspect: '4:5' }, 1080, 1350],
    [{ aspect: 'custom', width: 1280, height: 720 }, 1280, 720],
    [{ aspect: '16:9', fps: 24 }, 1920, 1080],
    [{ aspect: '9:16', fps: 60 }, 1080, 1920],
  ];
  for (const [canvas, w, h] of cases) {
    const spec = { ...base, canvas: { background: '#000000', safeArea: 'shorts', ...canvas } };
    const [file] = await renderFramesTo(spec, { frames: [20], dir: path.join(dir, `${w}x${h}-${canvas.fps ?? 30}`) });
    assert.deepEqual(pngSize(file), { width: w, height: h }, JSON.stringify(canvas));
  }
});

test('frames rendered on their own match a full render, frame for frame', { skip }, async () => {
  for (const name of ['hello-minimal', 'low-poly-3d']) {
    const dir = tmp();
    const spec = loadSpecFile(path.join(EXAMPLES, `${name}.json`));
    const full = await renderFramesTo(spec, { dir: path.join(dir, 'full'), sequence: true, scale: 0.25 });
    // A fixed spread of start points, plus a few seeded at random.
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const picks = [...new Set([0, 1, full.length - 1, ...Array.from({ length: 5 }, () => Math.floor(rand() * full.length))])];
    const alone = await renderFramesTo(spec, { dir: path.join(dir, 'alone'), frames: picks, scale: 0.25 });
    for (const [i, f] of picks.entries()) {
      if (name === 'low-poly-3d') {
        const d = frameDifference(alone[i], full[f]);
        if (!close(d)) keepDiff(`alone-frame-${f}`, alone[i], full[f]);
        assert.ok(close(d), `${name} frame ${f}: mean ${d.mean.toFixed(3)}, max ${d.max}, strongly changed ${(d.over * 100).toFixed(3)}%`);
      } else {
        assert.deepEqual(await frameHashes(alone[i]), await frameHashes(full[f]), `${name} frame ${f}`);
      }
    }
  }
});

test('a 30 second video gives a draft and a strip of key frames quickly', { skip }, async () => {
  const dir = tmp();
  const spec = {
    version: 1,
    canvas: { aspect: '9:16', fps: 30, background: '#101010' },
    defaults: { transition: { type: 'fade', duration: 0.4 } },
    scenes: Array.from({ length: 10 }, (_, i) => ({
      id: `s${i + 1}`,
      duration: 3.4,
      layers: [
        { id: 'n', type: 'text', text: String(i + 1), y: 0.35, size: 0.2, animations: [{ preset: 'pop' }] },
        { id: 't', type: 'text', text: `Step ${i + 1} of ten`, y: 0.6, size: 0.06, animations: [{ preset: 'typewriter', duration: 1 }] },
      ],
    })),
  };
  const started = Date.now();
  const res = await renderSpec(spec, { out: path.join(dir, 'draft.mp4'), draft: true, sceneCacheDir: path.join(dir, 'cache') });
  const seconds = (Date.now() - started) / 1000;
  console.log(`# 30 s draft + strip took ${seconds.toFixed(1)} s on ${os.availableParallelism()} cores`);
  assert.ok(res.seconds >= 30);
  assert.ok(fs.existsSync(res.strip));
  assert.equal(res.keyFrames.length, 11);
  assert.ok(seconds < 90, `draft took ${seconds.toFixed(1)} s`);
});

test('a route between real places draws itself on a flat map and on a globe, with attribution', { skip }, async () => {
  const dir = tmp();
  const spec = loadSpecFile(path.join(EXAMPLES, 'map-route.json'));
  // Early and late in each scene: the route grows, so later frames differ from earlier ones.
  const files = await renderFramesTo(spec, { frames: [20, 110, 135, 220], dir, scale: 0.5 });
  const [flatEarly, flatLate, globeEarly, globeLate] = files;
  for (const [a, b] of [[flatEarly, flatLate], [globeEarly, globeLate]]) assert.ok(frameDifference(a, b).mean > 1, 'the route should move between frames');
  // The attribution is light text near the bottom right, where the dark map has no light pixels of its own.
  for (const file of [flatLate, globeLate]) {
    const img = decodePng(file);
    let light = 0;
    for (let y = Math.floor(img.height * 0.7); y < img.height; y++) {
      for (let x = Math.floor(img.width * 0.5); x < img.width; x++) {
        const i = (y * img.width + x) * img.channels;
        if (img.data[i] > 130 && img.data[i + 1] > 130 && img.data[i + 2] > 130) light++;
      }
    }
    assert.ok(light > 20, `${path.basename(file)}: no attribution text found`);
  }
});

test('a brand kit puts its logo, colours and font over any style', { skip }, async () => {
  const dir = tmp();
  const branded = loadSpecFile(path.join(EXAMPLES, 'branded.json'));
  const fontFile = path.join(REPO_ROOT, 'node_modules', '@fontsource', 'noto-sans-devanagari', 'files', 'noto-sans-devanagari-devanagari-700-normal.woff2');
  const withFont = { ...branded, brand: { ...branded.brand, font: { family: 'Brand Sans', src: fontFile } } };
  const plain = { ...branded, brand: undefined };
  const [b] = await renderFramesTo(branded, { baseDir: EXAMPLES, frames: [60], dir: path.join(dir, 'b'), scale: 0.5 });
  const [p] = await renderFramesTo(plain, { baseDir: EXAMPLES, frames: [60], dir: path.join(dir, 'p'), scale: 0.5 });
  const [f] = await renderFramesTo(withFont, { baseDir: EXAMPLES, frames: [60], dir: path.join(dir, 'f'), scale: 0.5 });
  const img = decodePng(b);
  const px = (x, y) => Array.from(img.data.slice((y * img.width + x) * img.channels, (y * img.width + x) * img.channels + 3));
  // The brand's background replaces the style's, and its red logo sits in the top-right corner.
  const near = (a, c, tol = 24) => a.every((v, i) => Math.abs(v - c[i]) <= tol);
  assert.ok(near(px(5, Math.floor(img.height / 2)), [0x14, 0x21, 0x3d]), `background ${px(5, Math.floor(img.height / 2))}`);
  let red = 0;
  for (let y = 0; y < img.height * 0.3; y++) for (let x = Math.floor(img.width * 0.6); x < img.width; x++) if (near(px(x, y), [0xff, 0x5a, 0x5f], 30)) red++;
  assert.ok(red > 200, `logo pixels: ${red}`);
  assert.ok(frameDifference(b, p).mean > 3, 'the brand should change the frame');
  assert.ok(frameDifference(b, f).mean > 0.05, 'the brand font should change the text');
});

// Software 3D is what every other test uses. With MONSTER_TEST_GPU=1 (set on the macOS
// runner, which has a graphics device) the same scene also renders on the GPU through ANGLE.
test('a low-poly 3D scene renders with a graphics card', { skip: skip || (process.env.MONSTER_TEST_GPU ? false : 'set MONSTER_TEST_GPU=1 on a machine with a graphics device') }, async () => {
  const dir = tmp();
  const spec = loadSpecFile(path.join(EXAMPLES, 'low-poly-3d.json'));
  const [gpu] = await renderFramesTo(spec, { frames: [40], dir: path.join(dir, 'gpu'), scale: 0.5, gl: 'angle' });
  const [cpu] = await renderFramesTo(spec, { frames: [40], dir: path.join(dir, 'cpu'), scale: 0.5 });
  const d = frameDifference(gpu, cpu);
  // Same picture, drawn by different hardware: close, not identical.
  assert.ok(d.mean < 6, `GPU and software frames differ too much: mean ${d.mean.toFixed(2)}`);
  const img = decodePng(gpu);
  const colours = new Set();
  for (let i = 0; i < img.data.length; i += img.channels * 97) colours.add(`${img.data[i]},${img.data[i + 1]},${img.data[i + 2]}`);
  assert.ok(colours.size > 20, 'the GPU frame should show the scene, not a blank canvas');
});
