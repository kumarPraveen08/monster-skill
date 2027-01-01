// Speaks narration through the Python voice providers, with a cache, and
// resolves voices from the spec, the voice library and the video's language.
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { layout } from '../lib/paths.mjs';
import { AUDIO_PROJECT, venvPython } from '../lib/python.mjs';
import { readVoice } from './library.mjs';

export const DEFAULT_PROVIDER_BY_LANGUAGE = { hi: 'indic-parler' };

/** Turn a spec voice reference (name or object) into { provider, voice, language }. */
export function resolveVoice(ref, language, env = process.env) {
  let v = ref ?? {};
  if (typeof v === 'string') {
    const saved = readVoice(v, env);
    if (!saved) throw new Error(`There is no saved voice named "${v}". List them with: monster voices list`);
    v = saved;
  }
  const lang = v.language ?? language ?? 'en';
  const base = lang.split('-')[0];
  const provider = env.MONSTER_VOICE_PROVIDER || v.provider || DEFAULT_PROVIDER_BY_LANGUAGE[base] || 'kokoro';
  return { provider, voice: v.voice ?? '', language: lang };
}

function runPython(args, env) {
  const py = venvPython(env);
  if (!fs.existsSync(py)) throw new Error('Python for voices is not set up. Run: monster install');
  return new Promise((resolve, reject) => {
    const child = spawn(py, ['-m', 'monster_audio', ...args], { env: { ...env, PYTHONIOENCODING: 'utf-8' }, cwd: AUDIO_PROJECT });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

/** Speak text and return { wav, duration, words: [{text, start, end}] }, from the cache when it can. */
export async function speak(text, voice, { env = process.env } = {}) {
  const dir = path.join(layout(env).cache, 'voice');
  await fsp.mkdir(dir, { recursive: true });
  const key = crypto.createHash('sha256').update(JSON.stringify({ text, ...voice, v: 1 })).digest('hex').slice(0, 32);
  const wav = path.join(dir, `${key}.wav`);
  const meta = path.join(dir, `${key}.json`);
  if (fs.existsSync(wav) && fs.existsSync(meta)) return JSON.parse(fs.readFileSync(meta, 'utf8'));
  const textFile = path.join(dir, `${key}.txt`);
  await fsp.writeFile(textFile, text, 'utf8');
  const { code, out, err } = await runPython(['speak', '--provider', voice.provider, '--voice', voice.voice, '--lang', voice.language, '--text-file', textFile, '--out', wav], env);
  await fsp.rm(textFile, { force: true });
  let data;
  try {
    data = JSON.parse(out.trim().split('\n').pop());
  } catch {
    throw new Error(`The ${voice.provider} voice failed: ${(err || out).trim().split('\n').slice(-3).join(' ')}`);
  }
  if (code !== 0 || data.error) throw new Error(`The ${voice.provider} voice can't speak yet: ${data.error ?? err.trim()}`);
  const result = { wav, duration: data.duration, words: data.words, provider: data.provider, model: data.model, voice: data.voice, language: data.language };
  await fsp.writeFile(meta, JSON.stringify(result, null, 2));
  return result;
}
