// monster voices list | add | providers
import { listVoices, saveVoice } from '../audio/library.mjs';
import { installVoice, voiceInstalled, VOICE_PACKS } from '../audio/voices.mjs';
import { loadManifest } from '../lib/manifest.mjs';
import { toolStatus } from '../lib/tools.mjs';
import { confirm } from '../lib/ui.mjs';

export async function voices(positional, flags, { log = console.log, env = process.env, ask = confirm } = {}) {
  const sub = positional[1] ?? 'list';
  if (sub === 'list') {
    const all = listVoices(env);
    if (!all.length) log('No saved voices yet. Add one with: monster voices add <name> --provider=kokoro --voice=af_heart --language=en');
    for (const v of all) log(`${v.name}: ${v.provider}${v.voice ? ` (${v.voice})` : ''}, ${v.language}. Consent: ${v.consent}`);
    return all;
  }
  if (sub === 'add') {
    const v = saveVoice({ name: positional[2], provider: flags.provider, model: flags.model, voice: flags.voice, language: flags.language, sample: flags.sample ?? null, consent: flags.consent ?? '' }, env);
    log(`Saved voice "${v.name}". Use it in a spec with "narrator": "${v.name}".`);
    return v;
  }
  if (sub === 'providers') {
    log('Local voices (no key needed; each downloads once, after you say yes):');
    for (const [name, p] of Object.entries(VOICE_PACKS)) log(`  ${name}: ${p.languages}, ${p.size}, Apache-2.0${p.gated ? ', needs a Hugging Face token' : ''}${voiceInstalled(name, env) ? ' (installed)' : ''}`);
    log('  tone: an offline test voice for previews and tests');
    return VOICE_PACKS;
  }
  if (sub === 'install') {
    const name = positional[2];
    const pack = VOICE_PACKS[name];
    if (!pack) throw new Error(`Usage: monster voices install <${Object.keys(VOICE_PACKS).join('|')}>`);
    const yes = flags.yes || (await ask(`Download the ${name} voice (${pack.size})?`));
    if (!yes) {
      log('Nothing downloaded.');
      return null;
    }
    const uv = toolStatus(loadManifest(), 'uv', env);
    if (!uv.ok) throw new Error('uv is not installed. Run: monster install');
    await installVoice(name, { env, log, uvBin: uv.binPath });
    return name;
  }
  throw new Error(`Unknown voices command "${sub}". Use: list, add, providers, install`);
}
