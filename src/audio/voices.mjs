// Speaks narration through the Python voice providers, with a cache, and
// resolves voices from the spec, the voice library and the video's language.
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { layout } from '../lib/paths.mjs';
import { AUDIO_PROJECT, venvPython } from '../lib/python.mjs';
import { checkCloudVoice } from './cloud.mjs';
import { readVoice } from './library.mjs';

// Kokoro covers English and Hindi out of the box. Indic Parler-TTS is an opt-in for Hindi
// (and 20 more Indian languages) because its model needs a Hugging Face account and token.
export const DEFAULT_PROVIDER_BY_LANGUAGE = {};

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
  // A cloud voice runs only with the person's own key and their agreement to the notice.
  checkCloudVoice(voice.provider, env);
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

export const VOICE_PACKS = {
  kokoro: { extra: 'kokoro', size: 'about 520 MB (CPU PyTorch and spaCy) plus a 340 MB model', languages: 'English and Hindi', gated: false, license: 'Apache-2.0' },
  'indic-parler': { extra: 'indic', size: 'about 520 MB of packages plus a 3.75 GB model', languages: 'Hindi and 20 more Indian languages', gated: true, conflicts: ['pocket'], license: 'Apache-2.0' },
  pocket: { extra: 'pocket', size: 'about 250 MB of packages (shares PyTorch with kokoro) plus a 220 MB model per language', languages: 'English, French, German, Portuguese, Italian, Spanish and Dutch', gated: false, conflicts: ['indic-parler'], license: 'code MIT, model CC BY 4.0' },
};

/** Install a voice's packages (locked) and download its model. The caller asks the person first. */
export async function installVoice(name, { env = process.env, log = console.log, uvBin, language } = {}) {
  const pack = VOICE_PACKS[name];
  if (!pack) throw new Error(`Unknown voice "${name}". Choose: ${Object.keys(VOICE_PACKS).join(', ')}`);
  const { syncPython } = await import('../lib/python.mjs');
  // Keep any voice that is already installed, so installing one doesn't remove another,
  // except a voice whose packages can't share the environment with this one.
  const keep = Object.keys(VOICE_PACKS).filter((n) => n === name || (voiceInstalled(n, env) && !(pack.conflicts ?? []).includes(n)));
  for (const n of pack.conflicts ?? []) if (voiceInstalled(n, env)) log(`The ${n} voice's packages can't live beside ${name}'s, so ${n} stops working until you install it again.`);
  const extras = keep.map((n) => ['--extra', VOICE_PACKS[n].extra]).flat();
  log(`Installing the ${name} packages`);
  syncPython(uvBin, { env, extraArgs: extras });
  log(`Downloading the ${name} model`);
  const { code, out, err } = await runPython(['fetch', name, ...(language ? ['--lang', language] : [])], env);
  const data = JSON.parse(out.trim().split('\n').pop() || '{}');
  if (code !== 0 || data.error) {
    const msg = data.error ?? err.trim().split('\n').slice(-2).join(' ');
    if (/gated|restricted|log in|401|403/i.test(msg)) throw new Error(`The ${name} model needs a Hugging Face account: accept its terms at https://huggingface.co/ai4bharat/indic-parler-tts, then set HF_TOKEN to a read token and run this again.`);
    throw new Error(`Couldn't download the ${name} model: ${msg}`);
  }
  log(`The ${name} voice is ready.`);
}

export function voiceInstalled(name, env = process.env) {
  const dir = path.join(layout(env).models, 'hf', 'hub');
  const repo = { kokoro: 'models--hexgrad--Kokoro-82M', 'indic-parler': 'models--ai4bharat--indic-parler-tts', pocket: 'models--kyutai--pocket-tts-without-voice-cloning' }[name];
  return Boolean(repo && fs.existsSync(path.join(dir, repo)));
}
