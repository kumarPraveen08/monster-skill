// The YouTube steps through a real render: thumbnail, description, a Short and a cut.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pickScenes } from '../../src/commands/video.mjs';
import { probeDuration, runFfmpeg } from '../../src/render/ffmpeg.mjs';
import { renderSpec } from '../../src/render/render.mjs';
import { toSrt, cutRecording } from '../../src/youtube/cut.mjs';
import { THUMB, packageVideo } from '../../src/youtube/package.mjs';
import { browserMissing, probe } from './helpers.mjs';

const skip = browserMissing();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'monster-ytr-'));
const spec = () => ({
  version: 1,
  title: 'Three ways to save',
  canvas: { aspect: '16:9', resolution: '720p' },
  defaults: { style: 'flat-space-explainer', transition: { type: 'cut' } },
  scenes: [
    { id: 'intro', duration: 11, layers: [{ id: 't1', type: 'text', text: 'Why save' }] },
    { id: 'two', duration: 11, chapter: 'The second way', layers: [{ id: 't2', type: 'text', text: 'Way two' }] },
    { id: 'end', duration: 11, layers: [{ id: 't3', type: 'text', text: 'Wrap up' }] },
  ],
  youtube: { title: 'Three ways to save 20 percent every week', thumbnailText: 'SAVE MORE', description: 'A short guide.' },
});

test('package writes a 1280x720 JPEG under 2 MB, chapters and a title check', { skip }, async () => {
  const dir = tmp();
  const r = await packageVideo(spec(), { baseDir: dir, outBase: path.join(dir, 'v') });
  const p = await probe(r.files.thumbnail);
  assert.equal(p.width, THUMB.width);
  assert.equal(p.height, THUMB.height);
  assert.ok(fs.statSync(r.files.thumbnail).size < THUMB.maxBytes);
  assert.equal(fs.readFileSync(r.files.thumbnail).subarray(0, 2).toString('hex'), 'ffd8');
  assert.match(fs.readFileSync(r.files.description, 'utf8'), /00:00 Why save\n00:11 The second way\n00:22 Wrap up/);
  assert.ok(r.titleCheck.score > 0);
});

test('a Short from one scene is 9:16 and under 60 seconds', { skip }, async () => {
  const dir = tmp();
  const res = await renderSpec(pickScenes(spec(), { scenes: 'two', aspect: '9:16' }), { baseDir: dir, out: path.join(dir, 'short.mp4'), silent: true, draft: true, log: () => {} });
  const p = await probe(res.output);
  assert.ok(p.height > p.width);
  assert.ok(p.duration < 60);
});

test('cut removes the gap, keeps sound with picture, moves captions and leaves the original', { skip }, async () => {
  const dir = tmp();
  const res = await renderSpec({ ...spec(), scenes: [spec().scenes[0]] }, { baseDir: dir, out: path.join(dir, 'a.mp4'), silent: true, draft: true, log: () => {} });
  const wav = path.join(dir, 'tone.wav');
  const rate = 24000;
  const n = rate * 11;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  fs.writeFileSync(wav, b);
  const rec = path.join(dir, 'rec.mp4');
  await runFfmpeg(['-y', '-i', res.output, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-shortest', rec]);
  const srt = path.join(dir, 'rec.srt');
  fs.writeFileSync(srt, toSrt([
    { start: 0.3, end: 2, text: 'Hello and welcome to the video.' },
    { start: 2.1, end: 3.5, text: 'Today we talk about saving.' },
    { start: 7.4, end: 9, text: 'The first way is a budget.' },
    { start: 9.1, end: 10.5, text: 'Thanks for watching this.' },
  ]));
  const before = fs.statSync(rec).size;
  const r = await cutRecording(rec, srt);
  assert.ok(r.cuts.length >= 1);
  assert.equal(fs.statSync(rec).size, before, 'the original is untouched');
  const len = await probeDuration(r.output);
  assert.ok(Math.abs(len - r.kept) < 0.3, `${len} vs ${r.kept}`);
  assert.match(fs.readFileSync(r.captions, 'utf8'), /The first way is a budget/);
  const { stdout } = await runFfmpeg(['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', r.output], { bin: 'ffprobe' });
  assert.match(stdout, /audio/);
});
