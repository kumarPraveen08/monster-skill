import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { install } from '../src/commands/install.mjs';
import { plan, uninstall } from '../src/commands/uninstall.mjs';
import { ChecksumError } from '../src/lib/download.mjs';
import { REPO_ROOT } from '../src/lib/paths.mjs';
import { fixtureManifest, tempDir, exists } from './helpers.mjs';

async function sandbox(opts) {
  const dir = tempDir();
  const env = {
    ...process.env,
    MONSTER_HOME: path.join(dir, 'home'),
    CLAUDE_SKILLS_DIR: path.join(dir, 'skills'),
  };
  process.env.MONSTER_MANIFEST = await fixtureManifest(dir, opts);
  return { dir, env };
}
const quiet = () => {};
const never = async () => {
  throw new Error('should not ask');
};

test('install then uninstall leaves nothing behind and keeps other skills', async () => {
  const { env } = await sandbox();
  const other = path.join(env.CLAUDE_SKILLS_DIR, 'someone-elses-skill');
  fs.mkdirSync(other, { recursive: true });
  fs.writeFileSync(path.join(other, 'SKILL.md'), 'theirs');

  const { state } = await install({ 'skip-python': true }, { env, log: quiet, askReplace: never });
  const link = path.join(env.CLAUDE_SKILLS_DIR, 'video');
  assert.equal(fs.realpathSync(link), fs.realpathSync(path.join(REPO_ROOT, 'skills', 'video')));
  assert.deepEqual(Object.keys(state.tools).sort(), ['chrome-headless-shell', 'uv']);
  // Pretend a model and a cache were added later; uninstall must remove them too.
  fs.mkdirSync(path.join(env.MONSTER_HOME, 'models', 'kokoro'), { recursive: true });
  fs.writeFileSync(path.join(env.MONSTER_HOME, 'models', 'kokoro', 'weights.bin'), 'x');
  fs.mkdirSync(path.join(env.MONSTER_HOME, 'cache', 'scenes'), { recursive: true });

  const listed = plan(env).map((i) => i.kind);
  for (const kind of ['skill link', 'tools (uv, browser)', 'voice models', 'render and download caches', 'install record']) {
    assert.ok(listed.includes(kind), `uninstall should list ${kind}`);
  }

  const lines = [];
  const res = await uninstall({ yes: true }, { env, log: (l) => lines.push(l), ask: never });
  assert.match(lines[0], /This will remove/);
  assert.deepEqual(res.left, []);
  assert.equal(exists(env.MONSTER_HOME), false);
  assert.equal(exists(link), false);
  assert.equal(fs.readFileSync(path.join(other, 'SKILL.md'), 'utf8'), 'theirs');
  assert.deepEqual(fs.readdirSync(env.CLAUDE_SKILLS_DIR), ['someone-elses-skill']);
});

test('uninstall removes nothing when the answer is no', async () => {
  const { env } = await sandbox();
  await install({ 'skip-python': true }, { env, log: quiet, askReplace: never });
  const res = await uninstall({}, { env, log: quiet, ask: async () => false });
  assert.deepEqual(res.removed, []);
  assert.ok(exists(env.MONSTER_HOME));
});

test('install does not replace an existing "video" skill without asking', async () => {
  const { env } = await sandbox();
  const existing = path.join(env.CLAUDE_SKILLS_DIR, 'video');
  fs.mkdirSync(existing, { recursive: true });
  fs.writeFileSync(path.join(existing, 'SKILL.md'), 'theirs');
  let asked = false;
  const { state } = await install({ 'skip-python': true }, { env, log: quiet, askReplace: async () => ((asked = true), false) });
  assert.ok(asked);
  assert.equal(fs.readFileSync(path.join(existing, 'SKILL.md'), 'utf8'), 'theirs');
  assert.deepEqual(state.links, []);
  // Uninstall must not touch a skill it didn't make.
  await uninstall({ yes: true }, { env, log: quiet });
  assert.equal(fs.readFileSync(path.join(existing, 'SKILL.md'), 'utf8'), 'theirs');
});

test('a download that fails its checksum stops the install and installs nothing', async () => {
  const { env } = await sandbox({ badSha: true });
  await assert.rejects(install({ 'skip-python': true }, { env, log: quiet, askReplace: never }), ChecksumError);
  assert.equal(exists(path.join(env.MONSTER_HOME, 'tools', 'uv')), false);
  assert.equal(exists(path.join(env.CLAUDE_SKILLS_DIR, 'video')), false);
});

test('running install twice reuses the tools and keeps the link', async () => {
  const { env } = await sandbox();
  await install({ 'skip-python': true }, { env, log: quiet, askReplace: never });
  const lines = [];
  await install({ 'skip-python': true }, { env, log: (l) => lines.push(l), askReplace: never });
  assert.ok(lines.some((l) => /already installed/.test(l)));
  assert.ok(lines.some((l) => /Skill "video": kept/.test(l)));
});
