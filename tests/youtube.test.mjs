// The YouTube steps folded into monster: the borrowed tools run, and the glue around them.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { resolveTimeline } from '../engine/lib/timeline.js';
import { pickScenes } from '../src/commands/video.mjs';
import { hook, voiceFile } from '../src/commands/youtube.mjs';
import { validateSpec } from '../src/spec/validate.mjs';
import { chapterLines, chapterProblems, chaptersFromTimeline } from '../src/youtube/chapters.mjs';
import { keepRanges, mapTime, readCues, shiftCues, toSrt } from '../src/youtube/cut.mjs';
import { descriptionText, thumbnailSpec } from '../src/youtube/package.mjs';
import { sceneAt } from '../src/youtube/retention.mjs';
import { TOOLS, YOUTUBE_DIR, runTool } from '../src/youtube/tools.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'monster-yt-'));
const scene = (id, duration, text, extra = {}) => ({ id, duration, layers: [{ id: `${id}-t`, type: 'text', text }], ...extra });
const longSpec = () => ({
  version: 1,
  title: 'Three ways to save',
  canvas: { aspect: '16:9' },
  defaults: { style: 'flat-space-explainer', transition: { type: 'cut' } },
  scenes: [scene('intro', 12, 'Why save'), scene('one', 4, 'Way one'), scene('two', 14, 'Way two', { chapter: 'The second way' }), scene('three', 12, 'Way three'), scene('end', 12, 'Wrap up')],
  youtube: { title: 'Three ways to save money every week', thumbnailText: 'SAVE MORE', thumbnailScene: 'two', description: 'A short guide.', tags: ['money'] },
});

test('every borrowed tool and its credit are in the repo', () => {
  for (const t of TOOLS) assert.ok(fs.existsSync(path.join(YOUTUBE_DIR, 'tools', `${t}.py`)), t);
  assert.match(fs.readFileSync(path.join(YOUTUBE_DIR, 'LICENSE'), 'utf8'), /Jake Schincariol/);
  assert.match(fs.readFileSync(new URL('../NOTICE', import.meta.url), 'utf8'), /youtube-agent-skill/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(YOUTUBE_DIR, 'hooks.json'), 'utf8')).hooks.length, 21);
});

test('hookscore and title run and give scores', () => {
  const [h] = runTool('hookscore', ['--hook', 'I spent 30 days eating only rice, and day 12 nearly broke me.']);
  assert.ok(h.verdict >= 0 && h.verdict <= 100 && h.formula);
  const [t] = runTool('title', ['--title', 'I Tried Every Budget App for 30 Days', '--thumb', 'ONLY ONE WORKS']);
  assert.ok(t.score >= 0 && Array.isArray(t.issues));
  const lines = [];
  const rows = hook([null, 'You are wasting money.', 'I lost $4,000 in 11 days trading one stock.'], {}, { log: (l) => lines.push(l) });
  assert.equal(rows.length, 2);
  assert.ok(rows[0].verdict >= rows[1].verdict, 'best first');
});

test('the other four tools run on small inputs', () => {
  const dir = tmp();
  const srt = path.join(dir, 't.srt');
  const cues = Array.from({ length: 10 }, (_, i) => ({ start: i * 6 + (i === 4 ? 3 : 0), end: i * 6 + 4, text: i === 2 ? 'um so uh basically' : `Line number ${i} about the topic.` }));
  fs.writeFileSync(srt, toSrt(cues));
  const d = runTool('deadair', [srt]);
  assert.ok(Array.isArray(d.cuts) && d.cuts.length > 0);
  const c = runTool('chapters', [srt]);
  assert.equal(typeof c.valid, 'boolean');
  const csv = path.join(dir, 'r.csv');
  fs.writeFileSync(csv, `Video position (%),Absolute audience retention (%)\n${Array.from({ length: 20 }, (_, i) => `${i * 5},${i === 10 ? 40 : 100 - i * 2 - (i > 10 ? 20 : 0)}`).join('\n')}\n`);
  const r = runTool('retention', [csv, '--duration', '60']);
  assert.ok('hook_leak' in r && Array.isArray(r.cliffs));
  const sw = path.join(dir, 'c.json');
  fs.writeFileSync(sw, JSON.stringify(Array.from({ length: 8 }, (_, i) => ({ channel: i < 4 ? 'a' : 'b', title: `I tried ${i} things`, views: i === 1 ? 90000 : 1000 + i, url: `https://example.com/${i}` }))));
  assert.ok(runTool('swipe', [sw]));
});

test('chapters come from the scene timeline', () => {
  const spec = longSpec();
  const ch = chaptersFromTimeline(spec, resolveTimeline(spec));
  assert.deepEqual(ch.map((c) => c.start), [0, 16, 30, 42]);
  assert.equal(ch[0].start, 0);
  assert.equal(ch[1].title, 'The second way');
  assert.deepEqual(chapterProblems(ch), []);
  assert.match(chapterLines(ch), /^00:00 Why save\n00:16 The second way/);
  const short = { ...spec, scenes: spec.scenes.slice(0, 2) };
  assert.ok(chapterProblems(chaptersFromTimeline(short, resolveTimeline(short))).length > 0);
});

test('the description has chapters, and a map credit when there is a map', () => {
  const spec = longSpec();
  const text = descriptionText(spec, chaptersFromTimeline(spec, resolveTimeline(spec)));
  assert.match(text, /^A short guide\.\n\n00:00 Why save/);
  assert.doesNotMatch(text, /Natural Earth/);
  spec.scenes[0].layers.push({ id: 'm', type: 'map', route: [{ place: 'Paris' }, { place: 'Rome' }] });
  assert.match(descriptionText(spec, null), /Natural Earth/);
});

test('the thumbnail spec is a valid 1280x720 one-scene spec', () => {
  const spec = longSpec();
  const t = thumbnailSpec(spec);
  assert.equal(t.canvas.width, 1280);
  assert.equal(t.canvas.height, 720);
  assert.equal(t.scenes.length, 1);
  assert.ok(t.scenes[0].layers.some((l) => l.text === 'SAVE MORE'));
  const check = validateSpec(t);
  assert.ok(check.ok, check.errors?.map((e) => e.message).join('\n'));
});

test('the spec takes a youtube block and checks its thumbnail scene', () => {
  assert.ok(validateSpec(longSpec()).ok);
  const bad = longSpec();
  bad.youtube.thumbnailScene = 'nope';
  assert.ok(validateSpec(bad).errors.some((e) => /thumbnailScene/.test(e.message + e.path)));
});

test('--scenes and --aspect make a Short from part of a video', () => {
  const s = pickScenes(longSpec(), { scenes: 'two,three', aspect: '9:16' });
  assert.deepEqual(s.scenes.map((x) => x.id), ['two', 'three']);
  assert.equal(s.canvas.aspect, '9:16');
  assert.equal(s.canvas.safeArea, 'shorts');
  assert.ok(validateSpec(s).ok);
  assert.throws(() => pickScenes(longSpec(), { scenes: 'nope' }), /No scene called "nope"/);
});

test('cut keeps the right parts and moves the captions', () => {
  const keep = keepRanges([{ start: 2, end: 3 }, { start: 2.5, end: 4 }, { start: 8, end: 8.05 }], 10);
  assert.deepEqual(keep, [[0, 2], [4, 8], [8.05, 10]]);
  assert.equal(mapTime(1, keep), 1);
  assert.equal(mapTime(3, keep), null);
  assert.equal(mapTime(5, keep), 3);
  const cues = readCues('1\n00:00:01,000 --> 00:00:02,500\nhello\n\n2\n00:00:02,200 --> 00:00:03,000\ngone\n\n3\n00:00:05,000 --> 00:00:06,000\nlater\n');
  const moved = shiftCues(cues, keep);
  assert.deepEqual(moved.map((c) => [c.text, +c.start.toFixed(2), +c.end.toFixed(2)]), [['hello', 1, 2], ['later', 3, 4]]);
  assert.match(toSrt(moved), /00:00:03,000 --> 00:00:04,000\nlater/);
});

test('retention names the scene at a time', () => {
  const spec = longSpec();
  const tl = resolveTimeline(spec);
  assert.equal(sceneAt(tl, spec, 0).id, 'intro');
  assert.equal(sceneAt(tl, spec, 20).id, 'two');
  assert.equal(sceneAt(tl, spec, 59).id, 'end');
});

test('voice-file sets up the voice file once and never replaces it', () => {
  const dir = tmp();
  const env = { ...process.env, MONSTER_YOUTUBE_DIR: dir };
  const a = voiceFile([], {}, { log: () => {}, env });
  assert.equal(a.created, true);
  fs.writeFileSync(a.path, 'mine');
  const b = voiceFile([], {}, { log: () => {}, env });
  assert.equal(b.created, false);
  assert.equal(fs.readFileSync(a.path, 'utf8'), 'mine');
});
