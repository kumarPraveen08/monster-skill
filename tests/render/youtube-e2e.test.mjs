// Idea to YouTube files, in English and Hindi: the video, its thumbnail and description,
// and a Short, with the offline test voice. Nothing is uploaded anywhere.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pickScenes } from '../../src/commands/video.mjs';
import { venvPython } from '../../src/lib/python.mjs';
import { renderSpec } from '../../src/render/render.mjs';
import { starterSpec } from '../../src/spec/starter.mjs';
import { validateSpec } from '../../src/spec/validate.mjs';
import { packageVideo } from '../../src/youtube/package.mjs';
import { browserMissing, probe } from './helpers.mjs';

const skip = browserMissing() || (fs.existsSync(venvPython()) ? false : 'needs the voices Python: run monster install');
const env = { ...process.env, MONSTER_VOICE_PROVIDER: 'tone' };
const IDEAS = {
  en: 'Saving money is easier with a plan. First, write down what you spend for a week. Second, move a little to savings on payday. Third, cancel one thing you never use.',
  hi: 'योजना से पैसे बचाना आसान है। पहले, एक हफ्ते का खर्च लिखिए। दूसरा, तनख्वाह के दिन थोड़ा बचत में डालिए। तीसरा, जो चीज़ आप इस्तेमाल नहीं करते उसे बंद कीजिए।',
};

for (const [language, idea] of Object.entries(IDEAS)) {
  test(`${language}: idea to video, thumbnail, description and a Short`, { skip }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `monster-yte2e-${language}-`));
    const spec = starterSpec(idea, { language, aspect: '16:9', env });
    spec.canvas.resolution = '720p';
    spec.youtube = { title: language === 'en' ? 'Save 10 percent with 3 small habits' : '3 आदतों से 10 प्रतिशत बचाइए', thumbnailText: language === 'en' ? 'SAVE MORE' : 'ज़्यादा बचत', description: idea };
    assert.ok(validateSpec(spec).ok, JSON.stringify(validateSpec(spec).errors));
    const video = await renderSpec(spec, { baseDir: dir, out: path.join(dir, 'video.mp4'), draft: true, env, log: () => {} });
    assert.ok(fs.statSync(video.output).size > 0);
    const timings = Object.fromEntries(video.narration.filter((n) => n.seconds).map((n) => [n.id, n.seconds]));
    const pkg = await packageVideo(spec, { baseDir: dir, outBase: path.join(dir, 'video'), env, narrationTimings: timings });
    assert.ok(fs.existsSync(pkg.files.thumbnail));
    assert.ok(fs.readFileSync(pkg.files.description, 'utf8').startsWith(idea.slice(0, 20)));
    const ids = spec.scenes.slice(0, 2).map((s) => s.id).join(',');
    const short = await renderSpec(pickScenes(spec, { scenes: ids, aspect: '9:16' }), { baseDir: dir, out: path.join(dir, 'short.mp4'), draft: true, env, log: () => {} });
    const p = await probe(short.output);
    assert.ok(p.height > p.width);
    assert.ok(p.duration < 60);
  });
}
