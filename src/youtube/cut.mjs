// Cuts dead air, filler and retakes out of a recording. deadair.py (from youtube-agent-skill,
// MIT) finds the cuts in its transcript; FFmpeg writes a new file and the original stays as it is.
import fs from 'node:fs';
import path from 'node:path';
import { probeDuration, runFfmpeg } from '../render/ffmpeg.mjs';
import { runTool } from './tools.mjs';

/** The parts to keep: everything outside the cuts, merged and at least 0.1 s long. */
export function keepRanges(cuts, duration) {
  const sorted = [...cuts].sort((a, b) => a.start - b.start);
  const keep = [];
  let t = 0;
  for (const c of sorted) {
    if (c.start > t) keep.push([t, Math.min(c.start, duration)]);
    t = Math.max(t, c.end);
  }
  if (t < duration) keep.push([t, duration]);
  return keep.filter(([a, b]) => b - a >= 0.1).map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);
}

/** Where a time in the original lands in the cut file, or null when it was cut out. */
export function mapTime(t, keep) {
  let offset = 0;
  for (const [a, b] of keep) {
    if (t < a) return null;
    if (t <= b) return offset + (t - a);
    offset += b - a;
  }
  return null;
}

const srtTime = (t) => {
  const ms = Math.round(t * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  return `${h}:${m}:${s},${String(ms % 1000).padStart(3, '0')}`;
};
const parseTime = (s) => {
  const m = s.trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
};

/** Read SRT or VTT cues as [{start, end, text}]. */
export function readCues(text) {
  return text
    .replace(/\r/g, '')
    .split(/\n\n+/)
    .map((block) => {
      const lines = block.split('\n').filter(Boolean);
      const i = lines.findIndex((l) => l.includes('-->'));
      if (i < 0) return null;
      const [a, b] = lines[i].split('-->');
      return { start: parseTime(a), end: parseTime(b.split(' ')[1] ? b.trim().split(' ')[0] : b), text: lines.slice(i + 1).join('\n') };
    })
    .filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.end));
}

/** Captions moved to match the cut: cues inside a cut go, cues across a cut are trimmed. */
export function shiftCues(cues, keep) {
  const out = [];
  for (const c of cues) {
    for (const [a, b] of keep) {
      const s = Math.max(c.start, a);
      const e = Math.min(c.end, b);
      if (e - s >= 0.05) out.push({ start: mapTime(s, keep), end: mapTime(e, keep), text: c.text });
    }
  }
  return out;
}

export const toSrt = (cues) => cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');

/**
 * Cut a recording. Returns { output, captions, removed, kept, cuts }. With dryRun it only
 * reports what it would cut.
 */
export async function cutRecording(recording, transcript, { out, floor, dryRun = false, env = process.env } = {}) {
  recording = path.resolve(recording);
  transcript = path.resolve(transcript);
  if (!fs.existsSync(recording)) throw new Error(`There is no file at ${recording}`);
  if (!fs.existsSync(transcript)) throw new Error(`There is no transcript at ${transcript}`);
  const args = [transcript, ...(floor ? ['--floor', String(floor)] : [])];
  const edl = runTool('deadair', args, { env });
  const duration = await probeDuration(recording);
  const keep = keepRanges(edl.cuts, duration);
  const kept = keep.reduce((s, [a, b]) => s + (b - a), 0);
  const result = { cuts: edl.cuts, keep, removed: duration - kept, kept, output: null, captions: null };
  if (dryRun || !edl.cuts.length) return result;
  const ext = path.extname(recording) || '.mp4';
  const output = path.resolve(out ?? recording.replace(/(\.[^.]+)?$/, `-cut${ext}`));
  if (path.resolve(output) === path.resolve(recording)) throw new Error('The cut file must not replace the original; pick another --out');
  // Each kept part is re-encoded on its own (exact cut points, sound and picture together),
  // then the parts are joined without re-encoding.
  const tmp = fs.mkdtempSync(path.join(path.dirname(output), '.monster-cut-'));
  try {
    const files = [];
    for (const [i, [a, b]] of keep.entries()) {
      const part = path.join(tmp, `part-${String(i).padStart(4, '0')}.mp4`);
      await runFfmpeg(['-y', '-ss', String(a), '-i', recording, '-t', String(b - a), '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', part]);
      files.push(part);
    }
    const list = path.join(tmp, 'parts.txt');
    fs.writeFileSync(list, files.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
    await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', output]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const captions = output.replace(/\.[^.]+$/, '.srt');
  fs.writeFileSync(captions, toSrt(shiftCues(readCues(fs.readFileSync(transcript, 'utf8')), keep)), 'utf8');
  return { ...result, output, captions };
}
