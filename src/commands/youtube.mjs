// The YouTube steps, as monster commands the /video skill runs: hook, package, cut,
// retention, outliers and voice-file. The scoring and checking tools come from
// youtube-agent-skill by Jake Schincariol (MIT), in youtube/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { YOUTUBE_DIR, runTool } from '../youtube/tools.mjs';

export const VOICE_FILE = (env = process.env) => path.join(env.MONSTER_YOUTUBE_DIR ?? path.join(os.homedir(), '.claude', 'youtube'), 'voice.md');

/** monster hook "line" ["line" ...] | monster hook hooks.txt */
export function hook(positional, flags, { log = console.log, env = process.env } = {}) {
  const items = positional.slice(1);
  if (!items.length) throw new Error('Usage: monster hook "first line of the video" ["another" ...]  or  monster hook hooks.txt');
  const rows = items.length === 1 && fs.existsSync(items[0]) ? runTool('hookscore', [path.resolve(items[0])], { env }) : items.flatMap((h) => runTool('hookscore', ['--hook', h], { env }));
  rows.sort((a, b) => b.verdict - a.verdict);
  if (flags.json) log(JSON.stringify(rows, null, 2));
  else {
    for (const r of rows) log(`${String(r.verdict).padStart(3)} ${r.band.padEnd(7)} ${r.formula.padEnd(18)} ${r.hook}`);
    log('\nA score is a reason to look again, not a promise.');
  }
  return rows;
}

/** monster outliers collected.json [--min=2] */
export function outliers(positional, flags, { log = console.log, env = process.env } = {}) {
  const file = positional[1];
  if (!file) throw new Error('Usage: monster outliers collected.json [--min=2]');
  const r = runTool('swipe', [path.resolve(file), ...(flags.min ? ['--min', String(flags.min)] : [])], { env });
  log(JSON.stringify(r, null, 2));
  return r;
}

/** monster voice-file: set up ~/.claude/youtube/voice.md from the template, never replacing one. */
export function voiceFile(positional, flags, { log = console.log, env = process.env } = {}) {
  const dest = VOICE_FILE(env);
  if (fs.existsSync(dest)) {
    log(`Your voice file is already at ${dest}. It wasn't changed.`);
    return { path: dest, created: false };
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(YOUTUBE_DIR, 'voice-template.md'), dest);
  log(`Made ${dest} from the template. Fill it in (or ask Claude to write it from three of your videos); /video reads it before writing narration.`);
  return { path: dest, created: true };
}

async function styledSpec(file) {
  const { loadSpecFile, validateSpec } = await import('../spec/validate.mjs');
  const { resolvePlaces } = await import('../spec/places.mjs');
  const { stylesForSpec } = await import('../styles/catalog.mjs');
  const { applyStyles, brandStyles } = await import('../../engine/lib/style.js');
  const raw = loadSpecFile(file);
  const check = validateSpec(raw, { baseDir: path.dirname(file) });
  if (!check.ok) throw new Error(`The spec has problems:\n${check.errors.map((e) => `  - ${e.message}`).join('\n')}`);
  const spec = resolvePlaces(raw).spec;
  return { raw, plain: spec, spec: applyStyles(spec, brandStyles(stylesForSpec(spec), spec.brand)) };
}

async function timingsFor(spec, env, silent) {
  const { prepareAudio } = await import('../audio/narrate.mjs');
  const prepared = await prepareAudio(spec, { env, silent });
  return prepared.narrationTimings ?? {};
}

/** monster package spec.json [--out=videos/name] [--transcript=t.srt] [--no-thumbnail] */
export async function packageCmd(positional, flags, { log = console.log, env = process.env } = {}) {
  const file = positional[1] && path.resolve(positional[1]);
  if (!file) throw new Error('Usage: monster package spec.json [--out=path/name] [--transcript=recording.srt]');
  const { packageVideo } = await import('../youtube/package.mjs');
  const { raw, plain, spec } = await styledSpec(file);
  const slug = (raw.title ?? 'video').replace(/[^\p{L}\p{M}\p{N}-]+/gu, '-').toLowerCase() || 'video';
  const outBase = path.resolve(flags.out ?? path.join(path.dirname(file), 'out', slug)).replace(/\.(mp4|webm|gif|jpg|txt)$/i, '');
  const narrationTimings = await timingsFor(spec, env, Boolean(flags.silent));
  // The thumbnail render applies the styles itself, so it gets the spec before styling.
  const r = await packageVideo(plain, { baseDir: path.dirname(file), outBase, narrationTimings, transcript: flags.transcript && path.resolve(flags.transcript), thumbnail: flags.thumbnail !== false && !flags['no-thumbnail'], env });
  if (flags.json) log(JSON.stringify(r, null, 2));
  else {
    if (r.files.thumbnail) log(`Thumbnail: ${r.files.thumbnail}`);
    log(`Description: ${r.files.description}`);
    if (r.titleCheck) {
      log(`Title "${r.title}": ${r.titleCheck.score}/100`);
      for (const [, why] of r.titleCheck.issues) log(`  fix: ${why}`);
    }
    if (r.chapters.length) log(`Chapters: ${r.chapters.length}, in the description`);
    for (const p of r.chapterProblems) log(`  No chapters: ${p}`);
    log('Nothing was uploaded.');
  }
  return r;
}

/** monster cut recording.mp4 --transcript=recording.srt [--out=file] [--floor=0.35] [--dry-run] */
export async function cut(positional, flags, { log = console.log, env = process.env } = {}) {
  const rec = positional[1] && path.resolve(positional[1]);
  if (!rec || !flags.transcript) throw new Error('Usage: monster cut recording.mp4 --transcript=recording.srt [--out=file.mp4] [--dry-run]');
  const { cutRecording } = await import('../youtube/cut.mjs');
  const r = await cutRecording(rec, path.resolve(flags.transcript), { out: flags.out, floor: flags.floor, dryRun: Boolean(flags['dry-run']), env });
  if (flags.json) log(JSON.stringify(r, null, 2));
  else {
    log(`${r.cuts.length} cut${r.cuts.length === 1 ? '' : 's'}: ${r.removed.toFixed(1)}s out, ${r.kept.toFixed(1)}s left.`);
    for (const c of r.cuts.slice(0, 12)) log(`  ${c.kind.padEnd(6)} ${c.start.toFixed(2)}s to ${c.end.toFixed(2)}s  ${c.why}`);
    if (r.output) log(`Wrote ${r.output} and ${r.captions}. The original wasn't changed.`);
  }
  return r;
}

/** monster retention spec.json retention.csv */
export async function retention(positional, flags, { log = console.log, env = process.env } = {}) {
  const [, specFile, csv] = positional;
  if (!specFile || !csv) throw new Error('Usage: monster retention spec.json retention.csv');
  const { resolveTimeline } = await import('../../engine/lib/timeline.js');
  const { readRetention } = await import('../youtube/retention.mjs');
  const { spec } = await styledSpec(path.resolve(specFile));
  const timeline = resolveTimeline(spec, { narrationTimings: await timingsFor(spec, env, Boolean(flags.silent)) });
  const r = readRetention(path.resolve(csv), spec, timeline, { env });
  if (flags.json) log(JSON.stringify(r, null, 2));
  else {
    log(`Opening: ${r.hookLeak.toFixed(1)}% left in the first 30 seconds (scene "${r.hookScene.id}"). Under 25% is healthy.`);
    for (const c of r.cliffs) log(`  -${c.lost.toFixed(1)}% at ${c.seconds.toFixed(0)}s, in scene "${c.scene.id}"`);
    if (!r.cliffs.length) log('  No single drop: the loss is a steady slide, so tighten the middle.');
  }
  return r;
}
