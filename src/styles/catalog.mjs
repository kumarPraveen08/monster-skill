// The style catalog: one index file lists every style (tags, family, lane,
// license, version, hash), and a style file loads only when a video uses it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { REPO_ROOT } from '../lib/paths.mjs';

export const STYLES_DIR = path.join(REPO_ROOT, 'styles');
export const CATALOG = path.join(STYLES_DIR, 'catalog.json');
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateStyleFile = ajv.compile(JSON.parse(fs.readFileSync(path.join(STYLES_DIR, 'style.schema.json'), 'utf8')));

// Real brands, products, studios and creators a style must never be named after.
export const BANNED_NAMES = [
  'gta', 'grand theft', 'rockstar', 'sims', 'maxis', 'roblox', 'minecraft', 'mojang', 'pixar', 'disney', 'dreamworks',
  'kurzgesagt', 'vox', 'apple', 'iphone', 'nintendo', 'mario', 'zelda', 'playstation', 'sony', 'xbox', 'fortnite',
  'pokemon', 'zach', 'mkbhd', 'mrbeast', 'veritasium', 'ted-ed', 'netflix', 'marvel', 'lego', 'google maps',
];

// Hash with Unix line endings, so a checkout that turned them into CRLF still matches.
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).digest('hex');
const styleFile = (id) => path.join(STYLES_DIR, `${id}.json`);

export function styleFileErrors(style) {
  const errors = [];
  if (!validateStyleFile(style)) for (const e of validateStyleFile.errors) errors.push(`${e.instancePath || 'style'} ${e.message}`);
  const text = JSON.stringify([style.id, style.name, style.tags, style.description, style.options ?? {}]).toLowerCase();
  for (const banned of BANNED_NAMES) if (new RegExp(`\\b${banned.replace(/[-\s]/g, '[-\\s]?')}\\b`).test(text)) errors.push(`mentions "${banned}", a real brand or creator`);
  return errors;
}

/** The catalog the style files describe, without writing it. */
export function catalogFromFiles() {
  const entries = fs
    .readdirSync(STYLES_DIR)
    .filter((f) => f.endsWith('.json') && !['catalog.json', 'style.schema.json'].includes(f))
    .sort()
    .map((f) => {
      const file = path.join(STYLES_DIR, f);
      const s = JSON.parse(fs.readFileSync(file, 'utf8'));
      const errors = styleFileErrors(s);
      if (errors.length) throw new Error(`${f}: ${errors.join('; ')}`);
      if (`${s.id}.json` !== f) throw new Error(`${f}: the file name must be the style id`);
      return { id: s.id, name: s.name, family: s.family, kind: s.kind, lane: s.lane ?? 'full-web', tags: s.tags, mood: s.mood ?? null, aspects: s.aspects ?? ['9:16', '16:9', '1:1', '4:5'], license: s.license, version: s.version, extends: s.extends ?? null, description: s.description, sha256: sha(file) };
    });
  return { version: 1, count: entries.length, styles: entries };
}

/** Rebuild styles/catalog.json from the style files. */
export function buildCatalog() {
  const catalog = catalogFromFiles();
  fs.writeFileSync(CATALOG, `${JSON.stringify(catalog, null, 2)}\n`);
  return catalog;
}

export function readCatalog() {
  return JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
}

/** Search the catalog by words against id, name, tags, mood, family and description. No style file is loaded. */
export function searchStyles(query = '', catalog = readCatalog()) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const score = (s) => {
    const hay = [s.id, s.name, s.family, s.mood ?? '', s.description, ...s.tags].join(' ').toLowerCase();
    return words.reduce((n, w) => n + (s.tags.includes(w) ? 3 : 0) + (hay.includes(w) ? 1 : 0), 0);
  };
  if (!words.length) return catalog.styles;
  return catalog.styles.map((s) => [score(s), s]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).map(([, s]) => s);
}

/**
 * Load one style by id (optionally "id@version"), check its hash against the
 * catalog, and merge the styles it extends.
 */
export function loadStyle(ref, catalog = readCatalog(), seen = new Set()) {
  const [id, wanted] = ref.split('@');
  const entry = catalog.styles.find((s) => s.id === id);
  if (!entry) throw new Error(`There is no style "${id}". See the list with: monster styles`);
  if (wanted && !entry.version.startsWith(wanted)) throw new Error(`Style "${id}" is version ${entry.version}, but the spec asks for ${wanted}`);
  const file = styleFile(id);
  if (sha(file) !== entry.sha256) throw new Error(`Style "${id}" doesn't match its catalog entry; run: monster styles index`);
  const style = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (style.extends) {
    if (seen.has(style.extends)) throw new Error(`Style "${id}" extends itself through "${style.extends}"`);
    seen.add(id);
    const base = loadStyle(style.extends, catalog, seen);
    return { ...base, ...style, tokens: { ...base.tokens, ...style.tokens }, options: { ...base.options, ...style.options }, tags: style.tags };
  }
  return style;
}

/** The styles a spec uses, by id. */
export function stylesForSpec(spec, catalog) {
  const ids = new Set([spec.defaults?.style, ...spec.scenes.map((s) => s.style)].filter(Boolean));
  if (!ids.size) return {};
  catalog ??= readCatalog();
  return Object.fromEntries([...ids].map((ref) => [ref.split('@')[0], loadStyle(ref, catalog)]));
}
