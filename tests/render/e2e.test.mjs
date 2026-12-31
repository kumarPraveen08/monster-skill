// One sentence to a final MP4: the starter spec, a check, a draft and the final render,
// with narration and captions, in English and in Hindi. CI uses the offline test voice
// (MONSTER_VOICE_PROVIDER=tone); with Kokoro installed the same test speaks for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { newSpec } from '../../src/commands/video.mjs';
import { renderSpec } from '../../src/render/render.mjs';
import { loadSpecFile, validateSpec } from '../../src/spec/validate.mjs';
import { runFfmpeg } from '../../src/render/ffmpeg.mjs';
import { browserMissing } from './helpers.mjs';

const missing = browserMissing();
const skip = missing ? `render tests need the browser: ${missing}` : false;

async function streams(file) {
  const { stdout } = await runFfmpeg(['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', file], { bin: 'ffprobe' });
  const j = JSON.parse(stdout);
  return { types: j.streams.map((s) => s.codec_type), duration: Number(j.format.duration) };
}

const CASES = [
  ['English', 'Drink a glass of water when you wake up, because your body has gone hours without any.', 'en'],
  ['Hindi', 'सुबह उठते ही एक गिलास पानी पिएँ, क्योंकि रात भर शरीर को पानी नहीं मिलता।', 'hi'],
];

for (const [name, sentence, lang] of CASES) {
  test(`one ${name} sentence becomes a narrated, captioned MP4`, { skip, timeout: 600000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `e2e-${lang}-`));
    const file = newSpec(['new', sentence], { out: path.join(dir, 'video.json') }, { log: () => {} });
    const spec = loadSpecFile(file);
    assert.equal(spec.language, lang);
    assert.deepEqual(validateSpec(spec, { baseDir: dir }).errors, []);

    const draft = await renderSpec(spec, { baseDir: dir, out: path.join(dir, 'draft.mp4'), draft: true });
    assert.ok(fs.existsSync(draft.strip), 'the draft has a strip of key frames');

    const final = await renderSpec(spec, { baseDir: dir, out: path.join(dir, 'final.mp4') });
    const info = await streams(final.output);
    assert.deepEqual(info.types.sort(), ['audio', 'video']);
    assert.ok(info.duration > 1.5 && info.duration <= 60, `duration ${info.duration}`);
    assert.equal(final.width, 1080);
    const srt = fs.readFileSync(final.captions.srt, 'utf8');
    const firstWord = sentence.split(' ')[0].replace(/[,.]/g, '');
    assert.ok(srt.includes(firstWord), `captions include "${firstWord}"`);
  });
}
