// monster styles: list and search the looks, show one, save your own, preview it,
// and pull a colour palette out of a reference image.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { layout } from '../lib/paths.mjs';
import { decodePng } from '../lib/png.mjs';
import { loadStyle, newStyleErrors, readCatalog, searchStyles } from '../styles/catalog.mjs';

export async function styles(positional, flags, { log = console.log, env = process.env } = {}) {
  const known = ['list', 'search', 'show', 'add', 'remove', 'preview', 'colors'];
  // "monster styles warm paper" searches; only a known word picks a subcommand.
  const sub = known.includes(positional[1]) ? positional[1] : 'search';
  const words = known.includes(positional[1]) ? positional.slice(2) : positional.slice(1);
  const arg = words[0];
  const catalog = readCatalog(env);
  if (sub === 'list' || sub === 'search') {
    const found = searchStyles(words.join(' '), catalog);
    if (flags.json) log(JSON.stringify(found, null, 2));
    else for (const s of found) log(`${s.id.padEnd(26)} ${s.family.padEnd(14)} ${s.kind.padEnd(5)} ${s.source === 'user' ? '(yours) ' : ''}${s.description}`);
    return found;
  }
  if (sub === 'show') {
    if (!arg) throw new Error('Usage: monster styles show <id>');
    const style = loadStyle(arg, catalog);
    log(JSON.stringify(style, null, 2));
    return style;
  }
  if (sub === 'add') {
    if (!arg) throw new Error('Usage: monster styles add <style.json> [--force]');
    const style = JSON.parse(fs.readFileSync(path.resolve(arg), 'utf8'));
    const errors = newStyleErrors(style, env);
    if (errors.length) throw new Error(`The style has ${errors.length} problem${errors.length === 1 ? '' : 's'}:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
    const dir = layout(env).styles;
    const dest = path.join(dir, `${style.id}.json`);
    if (fs.existsSync(dest) && !flags.force) throw new Error(`You already have a style called "${style.id}". Add --force to replace it.`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dest, `${JSON.stringify(style, null, 2)}\n`);
    log(`Saved "${style.name}" as ${style.id}. Use it with "style": "${style.id}", or see it with: monster styles preview ${style.id}`);
    return dest;
  }
  if (sub === 'remove') {
    const entry = catalog.styles.find((s) => s.id === arg);
    if (!entry) throw new Error(`There is no style "${arg}".`);
    if (entry.source !== 'user') throw new Error(`"${arg}" is built in and can't be removed.`);
    fs.rmSync(path.join(layout(env).styles, `${arg}.json`));
    log(`Removed your style ${arg}.`);
    return arg;
  }
  if (sub === 'preview') {
    if (!arg) throw new Error('Usage: monster styles preview <id> [--out=file.mp4]');
    loadStyle(arg, catalog);
    const { sampleFor } = await import('../styles/gate.mjs');
    const { renderSpec } = await import('../render/render.mjs');
    const out = flags.out ?? path.join(os.tmpdir(), `monster-style-${arg}.mp4`);
    const res = await renderSpec(sampleFor(arg), { out, draft: true, silent: true, env, log: (m) => log(`  ${m}`) });
    log(`Preview: ${res.output}${res.strip ? `\nKey frames: ${res.strip}` : ''}`);
    return res;
  }
  if (sub === 'colors') {
    if (!arg) throw new Error('Usage: monster styles colors <image> [--count=6]');
    const palette = await imagePalette(path.resolve(arg), Number(flags.count ?? 6));
    log(palette.map((p) => `${p.hex}  ${Math.round(p.share * 100)}%`).join('\n'));
    return palette;
  }
}

/** The main colours of an image, most common first (k-means on a small copy). */
export async function imagePalette(file, count = 6) {
  const { runFfmpeg } = await import('../render/ffmpeg.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-palette-'));
  const small = path.join(tmp, 'small.png');
  try {
    await runFfmpeg(['-y', '-i', file, '-vf', 'scale=64:64:flags=area', '-frames:v', '1', '-pix_fmt', 'rgb24', small]);
    return paletteOf(decodePng(small), count);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

export function paletteOf(img, count = 6) {
  const px = [];
  for (let i = 0; i < img.width * img.height; i++) {
    const o = i * img.channels;
    if (img.channels === 4 && img.data[o + 3] < 128) continue;
    px.push([img.data[o], img.data[o + 1], img.data[o + 2]]);
  }
  if (!px.length) return [];
  // Start from evenly spread pixels so the result is the same every run.
  let centers = Array.from({ length: Math.min(count, px.length) }, (_, k) => px[Math.floor(((k + 0.5) * px.length) / count)].slice());
  let groups = [];
  for (let iter = 0; iter < 12; iter++) {
    groups = centers.map(() => []);
    for (const p of px) {
      let best = 0;
      let bd = Infinity;
      centers.forEach((c, k) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bd) [bd, best] = [d, k];
      });
      groups[best].push(p);
    }
    centers = groups.map((g, k) => (g.length ? [0, 1, 2].map((ch) => g.reduce((s, p) => s + p[ch], 0) / g.length) : centers[k]));
  }
  const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  return centers.map((c, k) => ({ hex: hex(c), share: groups[k].length / px.length })).filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
}
