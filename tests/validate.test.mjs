import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { REPO_ROOT } from '../src/lib/paths.mjs';
import { validateSpec, loadSpecFile } from '../src/spec/validate.mjs';

const EXAMPLES = path.join(REPO_ROOT, 'spec', 'examples');
const sample = () => loadSpecFile(path.join(EXAMPLES, 'hello-minimal.json'));
const messages = (spec, opts) => validateSpec(spec, opts).errors.map((e) => e.message);

test('the sample specs pass', () => {
  const files = fs.readdirSync(EXAMPLES).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 3);
  for (const f of files) {
    const r = validateSpec(loadSpecFile(path.join(EXAMPLES, f)), { baseDir: EXAMPLES });
    assert.deepEqual(r.errors, [], f);
  }
});

const cases = [
  ['a missing scene duration', (s) => delete s.scenes[2].duration, /Scene 3 \("end"\): needs "duration"/],
  ['a fit-to-narration scene with no narration', (s) => delete s.scenes[1].narration, /Scene 2 \("step-1"\): needs "narration"/],
  ['a misspelt field', (s) => (s.scenes[2].layers[0].colour = 'red'), /Scene 3 \("end"\), layer 1 \("outro"\): has an unknown field "colour"/],
  ['a font size above 1', (s) => (s.scenes[1].layers[2].size = 3), /layer 3 \("caption"\): "size" must be at most 1/],
  ['an unknown animation preset', (s) => s.scenes[0].layers[1].animations.push({ preset: 'wiggle' }), /animation 2: "preset" must be one of/],
  ['an animation with both preset and property', (s) => s.scenes[0].layers[1].animations.push({ preset: 'pop', property: 'x', from: 0, to: 1 }), /needs either a "preset", or "property"/],
  ['an unknown layer type', (s) => s.scenes[1].layers.push({ type: 'sticker' }), /layer 4 \(sticker\): "type" must be one of/],
  ['a text layer with no text', (s) => delete s.scenes[0].layers[1].text, /layer 2 \("headline"\): needs "text"/],
  ['a frame rate that is not offered', (s) => (s.canvas.fps = 29), /The canvas: "fps" must be one of: 24, 25, 30, 50, 60/],
  ['a custom canvas with no size', (s) => (s.canvas.aspect = 'custom'), /The canvas: needs "width"/],
  ['a preset canvas with a width', (s) => (s.canvas.width = 1000), /The canvas: is not allowed here/],
  ['an odd custom width', (s) => Object.assign(s.canvas, { aspect: 'custom', width: 1001, height: 1000 }), /"width" must be a multiple of 2/],
  ['repeated scene ids', (s) => (s.scenes[2].id = 'title'), /Scene 3 \("title"\): "id" is used by an earlier scene/],
  ['repeated layer ids', (s) => (s.scenes[1].layers[1].id = 'num'), /layer 2 \("num"\): "id" is used by another layer/],
  ['a layer that ends before it starts', (s) => Object.assign(s.scenes[0].layers[0], { start: 2, end: 1 }), /"end" must be after "start"/],
  ['a layer that starts after its scene ends', (s) => (s.scenes[0].layers[0].start = 9), /"start" is at or after the end of the scene/],
  ['a transition longer than its scene', (s) => (s.scenes[0].transition.duration = 3), /"transition.duration" \(3s\) must be shorter than the scene/],
  ['no scenes', (s) => (s.scenes = []), /The spec: "scenes" needs at least 1 item/],
  ['the wrong version', (s) => (s.version = 2), /"version" must be 1/],
];

for (const [name, mutate, expected] of cases) {
  test(`plain error for ${name}`, () => {
    const s = sample();
    mutate(s);
    const msgs = messages(s);
    assert.ok(msgs.some((m) => expected.test(m)), `got:\n${msgs.join('\n')}`);
  });
}

test('a missing image file is named with its full path', () => {
  const s = sample();
  s.scenes[0].layers.push({ id: 'pic', type: 'image', src: 'nope.png' });
  const msgs = messages(s, { baseDir: EXAMPLES });
  assert.ok(msgs.some((m) => /layer 3 \("pic"\): "src" points to a file that doesn't exist: .*nope\.png/.test(m)), msgs.join('\n'));
});

test('a spec longer than 60 seconds passes with a note', () => {
  const s = sample();
  s.scenes[0].duration = 70;
  const r = validateSpec(s);
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => /up to 60s/.test(w)));
});

test('a spec that is not an object fails plainly', () => {
  assert.equal(validateSpec([]).errors[0].message, 'The spec must be a JSON object');
});
