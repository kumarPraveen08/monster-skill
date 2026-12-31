// The style quality gate, the checks that need no browser. tests/render/styles.test.mjs
// compares each style's render with its stored reference frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { catalogFromFiles, readCatalog, styleFileErrors, STYLES_DIR } from '../src/styles/catalog.mjs';
import { GOLDEN_DIR, referenceFrames } from '../src/styles/gate.mjs';
import { REPO_ROOT } from '../src/lib/paths.mjs';

const catalog = readCatalog();
const familySource = fs.readFileSync(path.join(REPO_ROOT, 'engine', 'families', 'index.js'), 'utf8');
const families = [...familySource.matchAll(/^\s+'?([a-z0-9-]+)'?[:,]/gm)].map((m) => m[1]);

test('every style file passes its schema, has a license and names no real brand or creator', () => {
  for (const { id } of catalog.styles) {
    const style = JSON.parse(fs.readFileSync(path.join(STYLES_DIR, `${id}.json`), 'utf8'));
    assert.deepEqual(styleFileErrors(style), [], id);
    assert.ok(style.license.trim().length > 2, `${id} has no license`);
  }
});

test('the banned-name check catches real names in any part of a style', () => {
  const base = JSON.parse(fs.readFileSync(path.join(STYLES_DIR, `${catalog.styles[0].id}.json`), 'utf8'));
  assert.match(styleFileErrors({ ...base, name: 'Minecraft World' }).join(), /minecraft/);
  assert.match(styleFileErrors({ ...base, tags: [...base.tags, 'pixar'] }).join(), /pixar/);
  assert.match(styleFileErrors({ ...base, description: 'Looks like Grand Theft Auto' }).join(), /grand theft/);
  assert.deepEqual(styleFileErrors(base), []);
});

test('styles/catalog.json is up to date with the style files (run npm run styles:index)', () => {
  assert.deepEqual(catalog, catalogFromFiles());
});

test('every style uses a family the engine draws', () => {
  for (const s of catalog.styles) assert.ok(families.includes(s.family), `${s.id}: no "${s.family}" family in engine/families/index.js`);
});

test('every style has its reference frames (run npm run styles:reference <id>)', async () => {
  for (const { id } of catalog.styles) {
    const want = (await referenceFrames(id)).map((f) => `${f}.png`).sort();
    const dir = path.join(GOLDEN_DIR, id);
    const have = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
    assert.deepEqual(have, want, id);
  }
});
