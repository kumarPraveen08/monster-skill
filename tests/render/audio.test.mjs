// Narration, captions and music through a real render, with the offline test voice.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderSpec, renderFramesTo } from '../../src/render/render.mjs';
import { venvPython } from '../../src/lib/python.mjs';
import { runFfmpeg } from '../../src/render/ffmpeg.mjs';
import { LEAD, TAIL } from '../../src/audio/narrate.mjs';
import { browserMissing, probe } from './helpers.mjs';

const skip = browserMissing() || (fs.existsSync(venvPython()) ? false : 'needs the voices Python: run monster install');
const env = { ...process.env, MONSTER_VOICE_PROVIDER: 'tone' };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'monster-audio-'));

function writeChord(file, seconds = 20, rate = 24000) {
  const n = rate * seconds;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    b.writeInt16LE(Math.round(0.3 * ((Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 330 * t)) / 2) * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, b);
}

async function pcm(file) {
  const wav = `${file}.mono.wav`;
  await runFfmpeg(['-y', '-i', file, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', wav]);
  const b = fs.readFileSync(wav);
  const data = b.indexOf('data');
  const samples = new Int16Array(b.buffer.slice(b.byteOffset + data + 8, b.byteOffset + b.length));
  return { samples, rate: 48000 };
}
const rms = ({ samples, rate }, a, b) => {
  let s = 0;
  const from = Math.floor(a * rate);
  const to = Math.floor(b * rate);
  for (let i = from; i < to; i++) s += (samples[i] / 32768) ** 2;
  return Math.sqrt(s / (to - from));
};

const spec = (language, narration) => ({
  version: 1,
  language,
  canvas: { aspect: '9:16', fps: 30, background: '#000000', resolution: '720p' },
  audio: { tracks: [{ id: 'bed', kind: 'music', src: 'music.wav', volume: 0.8, fadeIn: 0, fadeOut: 0 }], captions: { mode: 'word' } },
  scenes: [
    { id: 'one', duration: 'fit-to-narration', narration: narration[0], layers: [{ type: 'text', text: 'One', y: 0.3 }] },
    { id: 'quiet', duration: 2, layers: [{ type: 'text', text: 'Quiet', y: 0.3 }] },
    { id: 'two', duration: 'fit-to-narration', narration: narration[1], layers: [{ type: 'text', text: 'Two', y: 0.3 }] },
  ],
});

test('scenes stretch to their narration, music dips under it, and caption files are written (English)', { skip }, async () => {
  const dir = tmp();
  writeChord(path.join(dir, 'music.wav'));
  const res = await renderSpec(spec('en', ['First, walk for ten minutes a day.', 'Then run for one minute, and walk again.']), { baseDir: dir, out: path.join(dir, 'en.mp4'), draft: true, env, sceneCacheDir: path.join(dir, 'cache') });
  // Fit to narration: each narrated scene is lead + voice + tail long.
  const [n1, n2] = res.narration;
  assert.ok(Math.abs(n1.start - LEAD) < 0.01);
  const total = LEAD + n1.seconds + TAIL + 2 + LEAD + n2.seconds + TAIL;
  assert.ok(Math.abs(res.seconds - total) < 0.15, `video ${res.seconds}s, expected about ${total}s`);
  const p = await probe(res.output);
  assert.equal(p.codec_name, 'h264');
  // Music: full before the voice, dipped while it speaks (in its leading silence), back in the quiet scene.
  const audio = await pcm(res.output);
  const before = rms(audio, 0.0, 0.04);
  const dipped = rms(audio, LEAD + 0.02, LEAD + 0.09);
  const quietStart = LEAD + n1.seconds + TAIL;
  const back = rms(audio, quietStart + 0.6, quietStart + 1.4);
  assert.ok(dipped / before < 0.4, `dipped ${dipped.toFixed(4)} vs before ${before.toFixed(4)}`);
  assert.ok(back / before > 0.85, `back ${back.toFixed(4)} vs before ${before.toFixed(4)}`);
  // Caption files with word-accurate cue times.
  const srt = fs.readFileSync(res.captions.srt, 'utf8');
  assert.match(srt, /^1\n00:00:00,350 --> /);
  assert.match(srt, /First, walk for ten minutes a day\./);
  assert.match(fs.readFileSync(res.captions.vtt, 'utf8'), /^WEBVTT\n\n00:00:00\.350 --> /);
});

test('Hindi narration gets word timings, captions on screen and caption files', { skip }, async () => {
  const dir = tmp();
  writeChord(path.join(dir, 'music.wav'));
  const s = spec('hi', ['पहले, रोज़ दस मिनट चलिए।', 'फिर एक मिनट दौड़िए, और फिर चलिए।']);
  const res = await renderSpec(s, { baseDir: dir, out: path.join(dir, 'hi.mp4'), draft: true, env, sceneCacheDir: path.join(dir, 'cache') });
  const srt = fs.readFileSync(res.captions.srt, 'utf8');
  assert.match(srt, /पहले, रोज़ दस मिनट चलिए।/);
  assert.match(srt, /फिर एक मिनट दौड़िए, और फिर चलिए।/);
  // A frame while the first words are spoken differs from the same frame with captions turned off.
  const frame = Math.round((LEAD + 0.3) * 30);
  const [withCaptions] = await renderFramesTo(s, { baseDir: dir, frames: [frame], dir: path.join(dir, 'on'), env, narrationTimings: {} });
  const off = { ...s, audio: { ...s.audio, captions: { enabled: false } } };
  const [without] = await renderFramesTo(off, { baseDir: dir, frames: [frame], dir: path.join(dir, 'off'), env });
  assert.notDeepEqual(fs.readFileSync(withCaptions), fs.readFileSync(without));
});

test('the cloud voice speaks through the voices Python, with the notice agreed and a key', { skip }, async () => {
  const http = await import('node:http');
  const { agree, withdraw, readAgreements } = await import('../../src/audio/cloud.mjs');
  const { speak } = await import('../../src/audio/voices.mjs');
  let body = null;
  const server = http.createServer((req, res) => {
    let data = '';
    req.on('data', (d) => (data += d));
    req.on('end', () => {
      body = JSON.parse(data);
      const rate = 24000;
      const pcm = Buffer.alloc(rate * 2 * 2);
      for (let i = 4800; i < rate * 2 - 4800; i++) pcm.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / rate)), i * 2);
      res.writeHead(200, { 'Content-Type': 'audio/pcm' });
      res.end(pcm);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const had = Boolean(readAgreements(process.env).openai);
  try {
    agree('openai');
    const cloudEnv = { ...process.env, MONSTER_VOICE_PROVIDER: '', MONSTER_OPENAI_API_KEY: 'test-key', MONSTER_OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}` };
    const text = `Cloud voice check ${Date.now()}.`;
    const r = await speak(text, { provider: 'openai', voice: 'coral', language: 'en' }, { env: cloudEnv });
    assert.equal(body.input, text);
    assert.equal(body.voice, 'coral');
    assert.ok(Math.abs(r.duration - 2) < 0.01);
    assert.equal(r.words.length, 4);
  } finally {
    if (!had) withdraw('openai');
    server.close();
  }
});
