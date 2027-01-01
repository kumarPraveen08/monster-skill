import assert from 'node:assert/strict';
import test from 'node:test';
import { captionCues, musicVolume, toSrt, toVtt } from '../src/audio/narrate.mjs';
import { saveVoice, readVoice, listVoices } from '../src/audio/library.mjs';
import { resolveVoice, speak } from '../src/audio/voices.mjs';
import { agree, checkCloudVoice, notice, readAgreements } from '../src/audio/cloud.mjs';
import { voices } from '../src/commands/voices.mjs';
import { tempDir } from './helpers.mjs';

const words = (text, start = 0, step = 0.4, scene = 'a') => text.split(' ').map((t, i) => ({ text: t, start: start + i * step, end: start + i * step + 0.3, scene }));

test('caption cues break at sentence ends and stay short', () => {
  const cues = captionCues(words('First, walk for ten minutes a day. Then run for one minute, and walk again.'));
  assert.deepEqual(cues.map((c) => c.text), ['First, walk for ten minutes a day.', 'Then run for one minute, and walk again.']);
  const long = captionCues(words('one two three four five six seven eight nine ten eleven twelve'));
  assert.ok(long.every((c) => c.words.length <= 9));
  assert.ok(long.length >= 2);
});

test('caption cues never span two scenes', () => {
  const cues = captionCues([...words('hello there', 0, 0.4, 'a'), ...words('next scene', 1, 0.4, 'b')]);
  assert.deepEqual(cues.map((c) => c.text), ['hello there', 'next scene']);
});

test('SRT and VTT files use the right time formats', () => {
  const cues = captionCues(words('पहले, रोज़ दस मिनट चलिए।', 61.5));
  assert.equal(toSrt(cues), '1\n00:01:01,500 --> 00:01:03,400\nपहले, रोज़ दस मिनट चलिए।\n');
  assert.equal(toVtt(cues), 'WEBVTT\n\n00:01:01.500 --> 00:01:03.400\nपहले, रोज़ दस मिनट चलिए।\n');
});

test('music dips under the voice and comes back after it', () => {
  const track = { start: 0, volume: 0.8, duck: true, fadeIn: 0, fadeOut: 0 };
  const voice = [{ start: 2, duration: 2 }];
  assert.equal(musicVolume(1, track, voice, 10), 0.8);
  assert.ok(Math.abs(musicVolume(3, track, voice, 10) - 0.8 * 0.22) < 1e-9);
  assert.ok(musicVolume(1.85, track, voice, 10) < 0.8 && musicVolume(1.85, track, voice, 10) > 0.8 * 0.22);
  assert.equal(musicVolume(5, track, voice, 10), 0.8);
  assert.equal(musicVolume(3, { ...track, duck: false }, voice, 10), 0.8);
  assert.equal(musicVolume(9.99, { ...track, fadeOut: 1 }, [], 10) < 0.01, true);
});

test('voices resolve from the language, the spec and the library', () => {
  const env = { ...process.env, MONSTER_HOME: tempDir() };
  delete env.MONSTER_VOICE_PROVIDER;
  assert.deepEqual(resolveVoice(undefined, 'en', env), { provider: 'kokoro', voice: '', language: 'en' });
  assert.deepEqual(resolveVoice(undefined, 'hi', env), { provider: 'kokoro', voice: '', language: 'hi' });
  assert.deepEqual(resolveVoice({ provider: 'kokoro', voice: 'af_heart' }, 'en', env).voice, 'af_heart');
  saveVoice({ name: 'calm-hindi', provider: 'indic-parler', voice: 'Divya, calm and clear', language: 'hi' }, env);
  assert.deepEqual(resolveVoice('calm-hindi', 'en', env), { provider: 'indic-parler', voice: 'Divya, calm and clear', language: 'hi' });
  assert.throws(() => resolveVoice('nobody', 'en', env), /no saved voice named "nobody"/);
});

test('the voice library keeps provider, model, language and a consent note', () => {
  const env = { ...process.env, MONSTER_HOME: tempDir() };
  const v = saveVoice({ name: 'narrator', provider: 'kokoro', model: 'hexgrad/Kokoro-82M', voice: 'af_heart', language: 'en' }, env);
  assert.match(v.consent, /no person was recorded/);
  assert.equal(readVoice('narrator', env).model, 'hexgrad/Kokoro-82M');
  assert.throws(() => saveVoice({ name: 'my-voice', provider: 'kokoro', language: 'en', sample: 'me.wav' }, env), /consent note/);
  saveVoice({ name: 'my-voice', provider: 'kokoro', language: 'en', sample: 'me.wav', consent: 'Recorded by Asha, written consent Dec 31 2026' }, env);
  assert.deepEqual(listVoices(env).map((x) => x.name).sort(), ['my-voice', 'narrator']);
});

test('a cloud voice needs the notice agreed and the person\'s own key before any call', async () => {
  const env = { MONSTER_HOME: tempDir() };
  assert.doesNotThrow(() => checkCloudVoice('kokoro', env), 'local voices need nothing');
  assert.throws(() => checkCloudVoice('openai', env), /sent to OpenAI[\s\S]*monster voices cloud openai/);
  // speak() stops before any audio is made or any text leaves the computer.
  await assert.rejects(speak('Hello', { provider: 'openai', voice: '', language: 'en' }, { env }), /monster voices cloud openai/);
  agree('openai', env);
  assert.throws(() => checkCloudVoice('openai', env), /MONSTER_OPENAI_API_KEY/);
  assert.doesNotThrow(() => checkCloudVoice('openai', { ...env, MONSTER_OPENAI_API_KEY: 'k' }));
});

test('monster voices cloud shows the notice, asks, and can be turned off', async () => {
  const env = { MONSTER_HOME: tempDir() };
  const lines = [];
  const log = (l) => lines.push(l);
  assert.equal(await voices([null, 'cloud', 'openai'], {}, { env, log, ask: async () => false }), false);
  assert.ok(lines.join('\n').includes(notice('openai')));
  assert.equal(readAgreements(env).openai, undefined);
  assert.equal(await voices([null, 'cloud', 'openai'], {}, { env, log, ask: async () => true }), true);
  assert.ok(readAgreements(env).openai.agreedAt);
  await voices([null, 'cloud', 'openai'], { off: true }, { env, log });
  assert.equal(readAgreements(env).openai, undefined);
});
