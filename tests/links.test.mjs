import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { inspectLink, linkSkill } from '../src/lib/links.mjs';
import { tempDir } from './helpers.mjs';

function setup() {
  const root = tempDir();
  const target = path.join(root, 'repo', 'skills', 'video');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'SKILL.md'), 'ours');
  return { root, target, linkPath: path.join(root, 'skills', 'video') };
}
const never = async () => {
  throw new Error('should not ask');
};

test('links a new skill, then keeps it on the next run', async () => {
  const { target, linkPath } = setup();
  assert.equal((await linkSkill({ target, linkPath, askReplace: never })).action, 'linked');
  assert.equal(inspectLink(linkPath, target).kind, 'ours');
  assert.equal((await linkSkill({ target, linkPath, askReplace: never })).action, 'kept');
});

test('an existing skill folder is left alone when the answer is no', async () => {
  const { target, linkPath } = setup();
  fs.mkdirSync(linkPath, { recursive: true });
  fs.writeFileSync(path.join(linkPath, 'SKILL.md'), 'theirs');
  let asked = '';
  const res = await linkSkill({ target, linkPath, askReplace: async (q) => ((asked = q), false) });
  assert.equal(res.action, 'skipped');
  assert.match(asked, /already exists/);
  assert.equal(fs.readFileSync(path.join(linkPath, 'SKILL.md'), 'utf8'), 'theirs');
});

test('replacing an existing folder keeps a backup', async () => {
  const { target, linkPath } = setup();
  fs.mkdirSync(linkPath, { recursive: true });
  fs.writeFileSync(path.join(linkPath, 'SKILL.md'), 'theirs');
  const res = await linkSkill({ target, linkPath, askReplace: async () => true });
  assert.equal(res.action, 'replaced');
  assert.equal(fs.readFileSync(path.join(res.backup, 'SKILL.md'), 'utf8'), 'theirs');
  assert.equal(fs.readFileSync(path.join(linkPath, 'SKILL.md'), 'utf8'), 'ours');
});
