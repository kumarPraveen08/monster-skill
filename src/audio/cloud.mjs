// Cloud voices: off until the person adds their own key and agrees to the notice.
// Nothing in the repo holds a key; the key is read from one named variable.
import fs from 'node:fs';
import path from 'node:path';
import { layout } from '../lib/paths.mjs';

export const CLOUD_VOICES = {
  openai: {
    company: 'OpenAI',
    keyVariable: 'MONSTER_OPENAI_API_KEY',
    model: 'gpt-4o-mini-tts',
    voices: 'alloy, ash, ballad, coral, echo, fable, nova, onyx, sage, shimmer (default coral)',
    keyPage: 'https://platform.openai.com/api-keys',
  },
};

const agreementFile = (env) => path.join(layout(env).home, 'cloud-voices.json');

export function notice(name) {
  const c = CLOUD_VOICES[name];
  return [
    `The ${name} voice is a cloud voice from ${c.company}.`,
    `- Each narration's text is sent to ${c.company} to be spoken, using your own key in ${c.keyVariable}.`,
    `- ${c.company}'s terms and charges apply to your account; monster-skill adds no key and pays nothing.`,
    '- Spoken audio is cached on this computer, so an unchanged line is sent only once.',
    '- The local voices (kokoro) keep everything on this computer.',
  ].join('\n');
}

export function readAgreements(env = process.env) {
  try {
    return JSON.parse(fs.readFileSync(agreementFile(env), 'utf8'));
  } catch {
    return {};
  }
}

export function agree(name, env = process.env) {
  if (!CLOUD_VOICES[name]) throw new Error(`Unknown cloud voice "${name}". Choose: ${Object.keys(CLOUD_VOICES).join(', ')}`);
  const all = { ...readAgreements(env), [name]: { agreedAt: new Date().toISOString() } };
  fs.mkdirSync(path.dirname(agreementFile(env)), { recursive: true });
  fs.writeFileSync(agreementFile(env), `${JSON.stringify(all, null, 2)}\n`);
  return all[name];
}

export function withdraw(name, env = process.env) {
  const all = readAgreements(env);
  delete all[name];
  fs.mkdirSync(path.dirname(agreementFile(env)), { recursive: true });
  fs.writeFileSync(agreementFile(env), `${JSON.stringify(all, null, 2)}\n`);
}

/** Throws with the fix unless the cloud voice has a key and the person agreed. No-op for local voices. */
export function checkCloudVoice(name, env = process.env) {
  const c = CLOUD_VOICES[name];
  if (!c) return;
  if (!readAgreements(env)[name]) throw new Error(`${notice(name)}\nTo allow it, run: monster voices cloud ${name} (it shows this notice and asks).`);
  if (!env[c.keyVariable]?.trim()) throw new Error(`The ${name} voice needs your own ${c.company} key in ${c.keyVariable}. Get one at ${c.keyPage}.`);
}
