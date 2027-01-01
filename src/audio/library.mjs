// The voice library: named voices saved with provider, model, language and a consent note.
import fs from 'node:fs';
import path from 'node:path';
import { layout } from '../lib/paths.mjs';

export const voicesDir = (env = process.env) => path.join(layout(env).home, 'voices');
const NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;

export function readVoice(name, env = process.env) {
  if (!NAME.test(name)) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(voicesDir(env), `${name}.json`), 'utf8'));
  } catch {
    return null;
  }
}

export function listVoices(env = process.env) {
  const dir = voicesDir(env);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
}

/**
 * Save a voice. A cloned voice (one made from a recording of a person) needs
 * a consent note saying that person agreed in writing.
 */
export function saveVoice({ name, provider, model = '', voice = '', language, sample = null, consent = '' }, env = process.env) {
  if (!NAME.test(name ?? '')) throw new Error('A voice name uses lowercase letters, digits and dashes, like "calm-narrator"');
  if (!provider) throw new Error('A saved voice needs a provider, like kokoro or indic-parler');
  if (!language) throw new Error('A saved voice needs a language, like en or hi');
  if (sample && !consent.trim()) throw new Error('A voice made from a recording needs a consent note: who agreed, and when, in writing');
  const entry = { name, provider, model, voice, language, sample, consent: consent.trim() || 'Model voice that ships with the provider; no person was recorded.', savedAt: new Date().toISOString() };
  fs.mkdirSync(voicesDir(env), { recursive: true });
  fs.writeFileSync(path.join(voicesDir(env), `${name}.json`), `${JSON.stringify(entry, null, 2)}\n`);
  return entry;
}
