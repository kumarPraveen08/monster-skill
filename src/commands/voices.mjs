// monster voices list | add | providers
import { listVoices, saveVoice } from '../audio/library.mjs';

const SIZES = { kokoro: '360 MB', 'indic-parler': '3.75 GB', tone: 'none (test voice)' };

export function voices(positional, flags, { log = console.log, env = process.env } = {}) {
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
    log('Local voices (no key needed; each model downloads once, after you say yes):');
    log(`  kokoro: English (default), ${SIZES.kokoro}, Apache-2.0`);
    log(`  indic-parler: Hindi and 20 more Indian languages (default for Hindi), ${SIZES['indic-parler']}, Apache-2.0`);
    log(`  tone: an offline test voice for previews and tests`);
    return SIZES;
  }
  throw new Error(`Unknown voices command "${sub}". Use: list, add, providers`);
}
