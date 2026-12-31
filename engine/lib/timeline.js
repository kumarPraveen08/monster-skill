// Pure timing and layout maths shared by the Node renderer and the Remotion
// composition. Nothing here reads the clock: every result follows from the spec.

export const ASPECTS = { '9:16': [9, 16], '16:9': [16, 9], '1:1': [1, 1], '4:5': [4, 5] };
export const RESOLUTIONS = { '720p': 720, '1080p': 1080, '1440p': 1440, '2160p': 2160 };

// Fractions of the frame kept clear of platform buttons and captions: [top, right, bottom, left].
export const SAFE_AREAS = {
  none: [0, 0, 0, 0],
  generic: [0.05, 0.05, 0.05, 0.05],
  youtube: [0.05, 0.05, 0.05, 0.05],
  tiktok: [0.1, 0.14, 0.2, 0.05],
  reels: [0.12, 0.12, 0.22, 0.05],
  shorts: [0.1, 0.14, 0.18, 0.05],
};
const VERTICAL_ONLY = new Set(['tiktok', 'reels', 'shorts']);

export const DEFAULT_TRANSITION_SECONDS = 0.5;
const WORDS_PER_SECOND = 2.6;

export function canvasSize(canvas) {
  if (canvas.aspect === 'custom') return { width: canvas.width, height: canvas.height };
  const short = RESOLUTIONS[canvas.resolution ?? '1080p'];
  const [w, h] = ASPECTS[canvas.aspect];
  const even = (n) => Math.round(n / 2) * 2;
  return w <= h ? { width: short, height: even((short * h) / w) } : { width: even((short * w) / h), height: short };
}

export function safeInsets(canvas, size = canvasSize(canvas)) {
  let name = canvas.safeArea ?? 'generic';
  if (VERTICAL_ONLY.has(name) && size.width >= size.height) name = 'generic';
  const [t, r, b, l] = SAFE_AREAS[name];
  return { top: t * size.height, right: r * size.width, bottom: b * size.height, left: l * size.width };
}

/** Seconds a scene lasts. Narration-fitted scenes use timings when given, otherwise a word-count estimate. */
export function sceneSeconds(scene, narrationTimings = {}) {
  if (typeof scene.duration === 'number') return scene.duration;
  const timed = narrationTimings[scene.id];
  if (typeof timed === 'number') return timed;
  const words = (scene.narration ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.5, Math.round((words / WORDS_PER_SECOND + 0.8) * 10) / 10);
}

export function transitionOf(spec, index) {
  if (index >= spec.scenes.length - 1) return { type: 'cut', duration: 0 };
  const tr = spec.scenes[index].transition ?? spec.defaults?.transition ?? { type: 'cut' };
  if (tr.type === 'cut') return { type: 'cut', duration: 0 };
  return { type: tr.type, duration: tr.duration ?? DEFAULT_TRANSITION_SECONDS };
}

/**
 * The whole timeline in frames. Scenes overlap by their transition, so
 * start[i] = sum over j < i of (frames[j] - transitionFrames[j]).
 * Segment i runs from the end of scene i's incoming transition to the end of
 * its outgoing one, so each frame belongs to exactly one segment.
 */
export function resolveTimeline(spec, { narrationTimings = {} } = {}) {
  const fps = spec.canvas.fps ?? 30;
  const size = canvasSize(spec.canvas);
  const scenes = spec.scenes.map((scene, i) => {
    const seconds = sceneSeconds(scene, narrationTimings);
    const transition = transitionOf(spec, i);
    return {
      id: scene.id,
      index: i,
      seconds,
      frames: Math.max(1, Math.round(seconds * fps)),
      transition: { ...transition, frames: Math.round(transition.duration * fps) },
    };
  });
  let cursor = 0;
  for (const s of scenes) {
    s.start = cursor;
    cursor += s.frames - s.transition.frames;
  }
  const last = scenes[scenes.length - 1];
  const totalFrames = last.start + last.frames;
  const segments = scenes.map((s, i) => {
    const incoming = i > 0 ? scenes[i - 1].transition.frames : 0;
    const from = s.start + incoming;
    const to = i < scenes.length - 1 ? scenes[i + 1].start + s.transition.frames : totalFrames;
    return { index: i, sceneId: s.id, from, to, frames: to - from, incomingFrames: incoming, outgoingFrames: s.transition.frames };
  });
  return { fps, ...size, safe: safeInsets(spec.canvas, size), scenes, segments, totalFrames, seconds: totalFrames / fps };
}
