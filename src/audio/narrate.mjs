// Voices every scene's narration, fits scenes to it, and lays out the audio
// (voice, music with dips under the voice, sound effects) and the caption words.
import { resolveTimeline } from '../../engine/lib/timeline.js';
import { captionCues, musicVolume } from '../../engine/lib/audio.js';

export { captionCues, musicVolume };
import { resolveVoice, speak } from './voices.mjs';

export const LEAD = 0.25; // seconds of quiet before narration starts in its scene
export const TAIL = 0.45; // seconds after it ends before the scene may end

/**
 * Returns { narrationTimings, timeline, audio: { voice, music, sfx }, captions, warnings }.
 * Times are seconds from the start of the video.
 */
export async function prepareAudio(spec, { env = process.env, log = () => {}, silent = false } = {}) {
  const warnings = [];
  if (silent) {
    // No voice: narrated scenes use a length estimated from their word count.
    const timeline = resolveTimeline(spec);
    return { narrationTimings: {}, timeline, audio: { voice: [], music: [], sfx: [], total: timeline.seconds }, captions: [], warnings };
  }
  const spoken = new Map();
  const scenesWithNarration = spec.scenes.filter((s) => s.narration?.trim());
  const voiceTracks = (spec.audio?.tracks ?? []).filter((t) => t.kind === 'voice' && t.text && !t.src);
  if (scenesWithNarration.length || voiceTracks.length) log(`Voicing ${scenesWithNarration.length + voiceTracks.length} narration line${scenesWithNarration.length + voiceTracks.length === 1 ? '' : 's'}`);
  for (const scene of scenesWithNarration) {
    const voice = resolveVoice(scene.voice ?? spec.audio?.narrator, spec.language, env);
    spoken.set(scene.id, await speak(scene.narration.trim(), voice, { env }));
  }
  const trackSpeech = new Map();
  for (const t of voiceTracks) trackSpeech.set(t.id, await speak(t.text.trim(), resolveVoice(t.voice ?? spec.audio?.narrator, t.language ?? spec.language, env), { env }));

  const narrationTimings = {};
  for (const scene of spec.scenes) {
    const s = spoken.get(scene.id);
    if (!s) continue;
    const needed = Math.round((LEAD + s.duration + TAIL) * 100) / 100;
    if (scene.duration === 'fit-to-narration') narrationTimings[scene.id] = needed;
    else if (scene.duration < LEAD + s.duration) warnings.push(`Scene "${scene.id}" is ${scene.duration}s but its narration needs ${needed}s; the voice will be cut off. Use "duration": "fit-to-narration".`);
  }
  const timeline = resolveTimeline(spec, { narrationTimings });
  const sceneStart = Object.fromEntries(timeline.scenes.map((s) => [s.id, s.start / timeline.fps]));

  const voice = [];
  const captions = [];
  for (const scene of spec.scenes) {
    const s = spoken.get(scene.id);
    if (!s) continue;
    const at = sceneStart[scene.id] + LEAD;
    const maxEnd = sceneStart[scene.id] + timeline.scenes.find((x) => x.id === scene.id).seconds;
    voice.push({ id: `narration-${scene.id}`, file: s.wav, start: at, duration: Math.min(s.duration, maxEnd - at), volume: 1 });
    for (const w of s.words) if (at + w.start < maxEnd) captions.push({ text: w.text, start: +(at + w.start).toFixed(3), end: +Math.min(at + w.end, maxEnd).toFixed(3), scene: scene.id });
  }
  const startOf = (t) => (t.scene ? sceneStart[t.scene] ?? 0 : 0) + (t.start ?? 0);
  for (const t of voiceTracks) {
    const s = trackSpeech.get(t.id);
    const at = startOf(t);
    voice.push({ id: t.id, file: s.wav, start: at, duration: s.duration, volume: t.volume ?? 1 });
    for (const w of s.words) captions.push({ text: w.text, start: +(at + w.start).toFixed(3), end: +(at + w.end).toFixed(3), scene: null });
  }
  captions.sort((a, b) => a.start - b.start);

  const files = (kind) => (spec.audio?.tracks ?? []).filter((t) => t.kind === kind || (kind === 'voice' && t.kind === 'voice' && t.src)).filter((t) => t.src);
  const music = files('music').map((t) => ({ id: t.id, src: t.src, start: startOf(t), volume: t.volume ?? 0.6, loop: t.loop ?? true, duck: t.duckUnderVoice ?? true, fadeIn: t.fadeIn ?? 1, fadeOut: t.fadeOut ?? 1.5 }));
  const sfx = files('sfx').map((t) => ({ id: t.id, src: t.src, start: startOf(t), volume: t.volume ?? 1 }));
  for (const t of files('voice')) voice.push({ id: t.id, src: t.src, start: startOf(t), volume: t.volume ?? 1 });

  return { narrationTimings, timeline, audio: { voice, music, sfx, total: timeline.seconds }, captions, warnings };
}

function stamp(t, sep) {
  const ms = Math.round(t * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`;
}

export function toSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');
}

export function toVtt(cues) {
  return `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')}`;
}

