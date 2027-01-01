// Pocket TTS through a real render: narration, word-timed captions and sound. Runs where the
// pocket voice is installed and MONSTER_TEST_POCKET=1 (the Voices workflow sets both).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { voiceInstalled } from '../../src/audio/voices.mjs';
import { renderSpec } from '../../src/render/render.mjs';
import { runFfmpeg } from '../../src/render/ffmpeg.mjs';
import { browserMissing } from './helpers.mjs';

const skip = browserMissing() || (!process.env.MONSTER_TEST_POCKET ? 'set MONSTER_TEST_POCKET=1 to run' : false) || (voiceInstalled('pocket') ? false : 'run: monster voices install pocket');

test('Pocket TTS narrates an English video with word-timed captions', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-pocket-'));
  const env = { ...process.env, MONSTER_VOICE_PROVIDER: '' };
  const spec = {
    version: 1,
    title: 'Pocket check',
    canvas: { aspect: '16:9', resolution: '720p' },
    defaults: { style: 'minimal-line-motion' },
    audio: { narrator: { provider: 'pocket', voice: 'alba' } },
    scenes: [
      { id: 'a', duration: 'fit-to-narration', narration: 'Saving money is easier with a plan.', layers: [{ id: 't', type: 'text', text: 'Saving money' }] },
      { id: 'b', duration: 'fit-to-narration', narration: 'First, write down what you spend for a week.', layers: [{ id: 't2', type: 'text', text: 'Write it down' }] },
    ],
  };
  const res = await renderSpec(spec, { baseDir: dir, out: path.join(dir, 'pocket.mp4'), draft: true, env });
  assert.equal(res.narration.length, 2);
  assert.ok(res.narration.every((n) => n.seconds > 1));
  const srt = fs.readFileSync(res.captions.srt, 'utf8');
  assert.match(srt, /Saving money is easier with a plan\./);
  assert.match(srt, /First, write down what you spend for a week\./);
  const { stdout } = await runFfmpeg(['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', res.output], { bin: 'ffprobe' });
  assert.match(stdout, /audio/);
});
