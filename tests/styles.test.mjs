// The style quality gate, the checks that need no browser. tests/render/styles.test.mjs
// compares each style's render with its stored reference frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { builtInCatalog, catalogFromFiles, engineFamilies, newStyleErrors, readCatalog, styleFileErrors, STYLES_DIR } from '../src/styles/catalog.mjs';
import { styles as stylesCommand, paletteOf } from '../src/commands/styles.mjs';
import os from 'node:os';
import { GOLDEN_DIR, referenceFrames } from '../src/styles/gate.mjs';

const catalog = builtInCatalog();
const families = engineFamilies();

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

test('your own style is checked, saved, listed, loaded and removed', async () => {
  const env = { ...process.env, MONSTER_HOME: fs.mkdtempSync(path.join(os.tmpdir(), 'monster-styles-')) };
  const file = path.join(env.MONSTER_HOME, 'mine.json');
  const mine = {
    id: 'sunset-chalk', name: 'Sunset Chalk', version: '1.0.0', family: 'line-art', kind: '2d', extends: 'line-art-growth',
    license: 'Mine', tags: ['chalk', 'warm'], description: 'Chalky lines on a warm sunset board.',
    tokens: { background: '#2b1d2f', text: '#fff4e6', accent: '#ff9f68' },
  };
  fs.writeFileSync(file, JSON.stringify(mine));
  const log = () => {};
  await stylesCommand(['styles', 'add', file], {}, { env, log });
  const entry = readCatalog(env).styles.find((s) => s.id === 'sunset-chalk');
  assert.equal(entry.source, 'user');
  const found = await stylesCommand(['styles', 'search', 'chalk'], {}, { env, log });
  assert.equal(found[0].id, 'sunset-chalk');
  await assert.rejects(stylesCommand(['styles', 'add', file], {}, { env, log }), /already have/);
  assert.match(newStyleErrors({ ...mine, id: 'map-route' }, env).join(), /built-in/);
  assert.match(newStyleErrors({ ...mine, family: 'nope' }, env).join(), /isn't one the engine draws|must be equal/);
  assert.match(newStyleErrors({ ...mine, name: 'Lego Bricks' }, env).join(), /lego/);
  await stylesCommand(['styles', 'remove', 'sunset-chalk'], {}, { env, log });
  assert.equal(readCatalog(env).styles.some((s) => s.id === 'sunset-chalk'), false);
  await assert.rejects(stylesCommand(['styles', 'remove', 'map-route'], {}, { env, log }), /built in/);
});

test('a palette comes out of an image, most common colour first', () => {
  const w = 10;
  const data = Buffer.alloc(w * w * 3);
  for (let i = 0; i < w * w; i++) data.set(i < 70 ? [20, 40, 200] : [250, 200, 10], i * 3);
  const pal = paletteOf({ width: w, height: w, channels: 3, data }, 2);
  assert.deepEqual(pal.map((p) => p.hex), ['#1428c8', '#fac80a']);
  assert.equal(Math.round(pal[0].share * 100), 70);
});

test('the skill file stays short and every family has its own guide, loaded only when used', () => {
  const skillDir = path.join(STYLES_DIR, '..', 'skills', 'video');
  const skill = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  assert.ok(skill.split('\n').length < 80, `SKILL.md has ${skill.split('\n').length} lines`);
  for (const family of engineFamilies()) {
    const guide = path.join(skillDir, 'families', `${family}.md`);
    assert.ok(fs.existsSync(guide), `no guide for ${family}`);
    assert.ok(fs.readFileSync(guide, 'utf8').length < 1500, `${family}.md is long`);
    assert.ok(!skill.includes(fs.readFileSync(guide, 'utf8').split('\n')[2]), `${family}.md is copied into SKILL.md`);
  }
});
