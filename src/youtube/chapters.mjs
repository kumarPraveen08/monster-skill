// YouTube chapters from a video's own scenes. YouTube shows chapters only when the list
// starts at 0:00, has at least three entries and every chapter lasts 10 seconds or more.
export const MIN_CHAPTER = 10;

export function timestamp(seconds) {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
}

/** The title a scene gives its chapter: its "chapter", else its first text layer, else its id. */
function sceneTitle(scene) {
  if (scene.chapter) return scene.chapter;
  const text = (scene.layers ?? []).find((l) => l.type === 'text' && l.text?.trim());
  if (text) return text.text.replace(/\s+/g, ' ').trim().slice(0, 60);
  return scene.id;
}

/**
 * Chapters from the timeline: a scene starts a new chapter once the current one has run
 * 10 seconds and at least 10 seconds of video are left. A short scene right before a long
 * or named one joins the chapter before it, so the long one gets the chapter.
 */
export function chaptersFromTimeline(spec, timeline) {
  const fps = timeline.fps;
  const total = timeline.totalFrames / fps;
  const scenes = timeline.scenes.map((s, i) => ({ start: s.start / fps, title: sceneTitle(spec.scenes[i]), named: Boolean(spec.scenes[i].chapter) }));
  scenes.forEach((s, i) => (s.end = scenes[i + 1]?.start ?? total));
  const chapters = [];
  scenes.forEach((s, i) => {
    const last = chapters[chapters.length - 1];
    const next = scenes[i + 1];
    const yields = next && s.end - s.start < MIN_CHAPTER && next.start - (last?.start ?? 0) >= MIN_CHAPTER && (next.named || next.end - next.start >= MIN_CHAPTER);
    if (!last) chapters.push({ start: 0, title: s.title });
    else if (!yields && s.start - last.start >= MIN_CHAPTER && total - s.start >= MIN_CHAPTER) chapters.push({ start: s.start, title: s.title });
  });
  return chapters.map((c, i) => ({ ...c, seconds: (chapters[i + 1]?.start ?? total) - c.start, label: timestamp(c.start) }));
}

/** Problems that would stop YouTube showing these chapters (empty when they're fine). */
export function chapterProblems(chapters) {
  const problems = [];
  if (chapters.length < 3) problems.push(`YouTube needs at least 3 chapters; this video gives ${chapters.length} (it needs about 30 seconds and scenes of 10 seconds or more)`);
  if (chapters.length && chapters[0].start !== 0) problems.push('the first chapter must start at 00:00');
  for (const c of chapters) if (c.seconds < MIN_CHAPTER) problems.push(`"${c.title}" lasts ${c.seconds.toFixed(1)}s; each chapter needs 10 seconds`);
  return problems;
}

export const chapterLines = (chapters) => chapters.map((c) => `${c.label} ${c.title}`).join('\n');
