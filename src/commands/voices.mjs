// monster voices list | add | providers | install | cloud
import { listVoices, saveVoice } from '../audio/library.mjs';
import { CLOUD_VOICES, agree, notice, readAgreements, withdraw } from '../audio/cloud.mjs';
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
    for (const [name, p] of Object.entries(VOICE_PACKS)) log(`  ${name}: ${p.languages}, ${p.size}, ${p.license}${p.gated ? ', needs a Hugging Face token' : ''}${voiceInstalled(name, env) ? ' (installed)' : ''}`);
    log('  tone: an offline test voice for previews and tests');
    log('Cloud voices (off until you add your own key and agree; the text is sent to the company):');
    const agreed = readAgreements(env);
    for (const [name, c] of Object.entries(CLOUD_VOICES)) log(`  ${name}: ${c.company} ${c.model}, key in ${c.keyVariable}${agreed[name] ? ' (agreed)' : ''}${env[c.keyVariable] ? ' (key set)' : ''}`);
    return VOICE_PACKS;
  }
  if (sub === 'install') {
    const name = positional[2];
    const pack = VOICE_PACKS[name];
    if (!pack) throw new Error(`Usage: monster voices install <${Object.keys(VOICE_PACKS).join('|')}>`);
    const yes = flags.yes || (await ask(`Download the ${name} voice${flags.language ? ` for ${flags.language}` : ''} (${pack.size})?`));
    if (!yes) {
      log('Nothing downloaded.');
      return null;
    }
    const uv = toolStatus(loadManifest(), 'uv', env);
    if (!uv.ok) throw new Error('uv is not installed. Run: monster install');
    await installVoice(name, { env, log, uvBin: uv.binPath, language: flags.language });
    return name;
  }
  if (sub === 'cloud') {
    const name = positional[2];
    if (!CLOUD_VOICES[name]) throw new Error(`Usage: monster voices cloud <${Object.keys(CLOUD_VOICES).join('|')}> [--off]`);
    if (flags.off) {
      withdraw(name, env);
      log(`The ${name} voice is off again.`);
      return false;
    }
    log(notice(name));
    const yes = await ask(`Allow the ${name} voice?`);
    if (!yes) {
      log('Nothing changed; the cloud voice stays off.');
      return false;
    }
    agree(name, env);
    const c = CLOUD_VOICES[name];
    log(`The ${name} voice is allowed. Use it with "narrator": { "provider": "${name}", "voice": "coral" }.${env[c.keyVariable] ? '' : ` Set ${c.keyVariable} to your key first (${c.keyPage}).`} Turn it off with: monster voices cloud ${name} --off`);
    return true;
  }
  throw new Error(`Unknown voices command "${sub}". Use: list, add, providers, install, cloud`);
}
