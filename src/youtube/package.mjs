// Everything YouTube asks for beside the video: a thumbnail, a checked title, chapters
// and a description file. Nothing is uploaded; the person publishes by hand.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveTimeline } from '../../engine/lib/timeline.js';
import { runFfmpeg } from '../render/ffmpeg.mjs';
import { chapterLines, chapterProblems, chaptersFromTimeline } from './chapters.mjs';
import { runTool } from './tools.mjs';

export const THUMB = { width: 1280, height: 720, maxBytes: 2 * 1024 * 1024 };
const VISUAL_LAYERS = new Set(['image', 'video', 'shape', 'model3d', 'map', 'character']);

/** A one-scene 1280x720 spec: the chosen scene's pictures in the video's style, with big thumbnail text. */
export function thumbnailSpec(spec) {
  const yt = spec.youtube ?? {};
  const pick = spec.scenes.find((s) => s.id === yt.thumbnailScene) ?? spec.scenes[0];
  const text = yt.thumbnailText ?? spec.title ?? '';
  const layers = (pick.layers ?? [])
    .filter((l) => VISUAL_LAYERS.has(l.type))
    .map((l) => {
      const still = { ...l, animations: [] };
      delete still.say; // a speech bubble would cover the thumbnail text
      return still;
    });
  if (text) layers.push({ id: 'thumbnail-text', type: 'text', text, y: 0.5, size: 0.17, weight: 800, width: 0.9, animations: [] });
  const style = pick.style ?? spec.defaults?.style;
  return {
    version: 1,
    title: `${spec.title ?? 'video'} thumbnail`,
    ...(spec.language ? { language: spec.language } : {}),
    canvas: { aspect: 'custom', width: THUMB.width, height: THUMB.height, fps: 30, safeArea: 'generic', ...(spec.canvas.background ? { background: spec.canvas.background } : {}) },
    defaults: { ...(spec.defaults ?? {}), ...(style ? { style } : {}), transition: { type: 'cut' } },
    ...(spec.brand ? { brand: spec.brand } : {}),
    scenes: [{ id: 'thumbnail', duration: 2, ...(pick.background ? { background: pick.background } : {}), layers }],
  };
}

/** Render the thumbnail JPEG, lowering quality until it fits under 2 MB. */
export async function renderThumbnail(spec, out, { baseDir = process.cwd(), env = process.env } = {}) {
  const { renderFramesTo } = await import('../render/render.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-thumb-'));
  try {
    const [png] = await renderFramesTo(thumbnailSpec(spec), { baseDir, frames: [50], dir, env, silent: true });
    for (const q of [2, 4, 6, 9, 13]) {
      await runFfmpeg(['-y', '-i', png, '-frames:v', '1', '-q:v', String(q), out]);
      if (fs.statSync(out).size <= THUMB.maxBytes) break;
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

/** The credits a video needs in its description. */
export function credits(spec) {
  const lines = [];
  if (spec.scenes.some((s) => (s.layers ?? []).some((l) => l.type === 'map'))) lines.push('Map data: Natural Earth.');
  return lines;
}

export function descriptionText(spec, chapters) {
  const yt = spec.youtube ?? {};
  const parts = [];
  if (yt.description) parts.push(yt.description.trim());
  if (chapters?.length) parts.push(chapterLines(chapters));
  const c = credits(spec);
  if (c.length) parts.push(c.join('\n'));
  return `${parts.join('\n\n')}\n`;
}

/**
 * Write <base>.thumbnail.jpg, <base>.description.txt and <base>.youtube.json beside the video.
 * Returns what was written and what to fix.
 */
export async function packageVideo(spec, { baseDir = process.cwd(), outBase, narrationTimings = {}, transcript, thumbnail = true, env = process.env } = {}) {
  const yt = spec.youtube ?? {};
  const timeline = resolveTimeline(spec, { narrationTimings });
  let chapters;
  if (transcript) {
    const r = runTool('chapters', [transcript], { env });
    chapters = r.chapters.map((c) => ({ start: c.start, title: c.draft_title, seconds: c.seconds, label: c.label }));
  } else {
    chapters = chaptersFromTimeline(spec, timeline);
  }
  const problems = chapterProblems(chapters);
  const useChapters = problems.length === 0;
  fs.mkdirSync(path.dirname(outBase), { recursive: true });
  const description = `${outBase}.description.txt`;
  fs.writeFileSync(description, descriptionText(spec, useChapters ? chapters : null), 'utf8');
  const title = yt.title ?? spec.title ?? '';
  const titleCheck = title ? runTool('title', ['--title', title, ...(yt.thumbnailText ? ['--thumb', yt.thumbnailText] : [])], { env })[0] : null;
  const thumb = thumbnail ? await renderThumbnail(spec, `${outBase}.thumbnail.jpg`, { baseDir, env }) : null;
  const summary = {
    title,
    thumbnailText: yt.thumbnailText ?? null,
    tags: yt.tags ?? [],
    titleCheck,
    chapters: useChapters ? chapters : [],
    chapterProblems: problems,
    files: { description, thumbnail: thumb },
  };
  fs.writeFileSync(`${outBase}.youtube.json`, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  return { ...summary, summary: `${outBase}.youtube.json` };
}
