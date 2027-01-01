// Reads a YouTube Studio audience-retention export with retention.py (from youtube-agent-skill,
// MIT) and names the scene of a monster video where each drop happens.
import { runTool } from './tools.mjs';

export function sceneAt(timeline, spec, seconds) {
  const frame = Math.round(seconds * timeline.fps);
  let hit = timeline.scenes[0];
  for (const s of timeline.scenes) if (s.start <= frame) hit = s;
  const i = hit.index;
  return { index: i, id: spec.scenes[i].id, start: hit.start / timeline.fps };
}

/** Returns { hookLeak, hookScene, cliffs: [{ seconds, lost, scene }], slide, end }. */
export function readRetention(csv, spec, timeline, { env = process.env } = {}) {
  const r = runTool('retention', [csv, '--duration', String(timeline.seconds)], { env });
  const cliffs = r.cliffs
    .map((c) => ({ seconds: c.at_seconds ?? c.from, lost: c.lost }))
    .filter((c) => c.seconds <= timeline.seconds + 1)
    .map((c) => ({ ...c, scene: sceneAt(timeline, spec, Math.min(c.seconds, timeline.seconds - 0.01)) }));
  return { hookLeak: r.hook_leak, hookScene: sceneAt(timeline, spec, 0), cliffs, slide: r.slide_per_unit, end: r.end, start: r.start };
}
