import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { runDoctor } from '../src/commands/doctor.mjs';
import { installCommand } from '../src/lib/linux-libs.mjs';
import { nodeVersionOk } from '../src/commands/install.mjs';
import { tempDir } from './helpers.mjs';

test('doctor checks Python, FFmpeg, fonts and browser libraries', () => {
  const env = { ...process.env, MONSTER_HOME: path.join(tempDir(), 'home') };
  delete process.env.MONSTER_MANIFEST;
  const names = runDoctor({ env }).results.map((r) => r.name);
  for (const n of ['Node.js', 'Node packages', 'uv', 'chrome-headless-shell', 'Python', 'FFmpeg', 'Fonts', 'Claude Code skill']) {
    assert.ok(names.includes(n), `missing check ${n}`);
  }
  if (process.platform === 'linux') assert.ok(names.includes('Browser libraries'));
});

test('every failed check prints a fix', () => {
  const env = { ...process.env, MONSTER_HOME: path.join(tempDir(), 'home') };
  const report = runDoctor({ env });
  assert.equal(report.ok, false, 'an empty MONSTER_HOME cannot pass');
  for (const r of report.results.filter((x) => !x.ok)) assert.ok(r.fix, `${r.name} failed without a fix`);
  const skill = report.results.find((r) => r.name === 'Claude Code skill');
  assert.match(skill.fix, /monster\.mjs" install/);
});

test('FFmpeg and fonts come from the locked Node packages', () => {
  const env = { ...process.env, MONSTER_HOME: path.join(tempDir(), 'home') };
  const byName = Object.fromEntries(runDoctor({ env }).results.map((r) => [r.name, r]));
  assert.equal(byName.Fonts.ok, true, byName.Fonts.detail);
  if (!(process.platform === 'win32' && process.arch === 'arm64')) assert.equal(byName.FFmpeg.ok, true, byName.FFmpeg.detail);
});

test('the library fix names the right packages per distro', () => {
  const missing = ['libnss3.so', 'libasound.so.2', 'libgbm.so.1'];
  assert.equal(installCommand(missing, { ID: 'ubuntu', ID_LIKE: 'debian', VERSION_ID: '24.04' }), 'sudo apt-get update && sudo apt-get install -y libasound2t64 libgbm1 libnss3');
  assert.equal(installCommand(missing, { ID: 'ubuntu', ID_LIKE: 'debian', VERSION_ID: '22.04' }), 'sudo apt-get update && sudo apt-get install -y libasound2 libgbm1 libnss3');
  assert.equal(installCommand(missing, { ID: 'fedora', VERSION_ID: '41' }), 'sudo dnf install -y alsa-lib mesa-libgbm nss');
  assert.equal(installCommand(missing, { ID: 'alpine' }), null);
});

test('Node version check', () => {
  assert.equal(nodeVersionOk('20.10.0'), false);
  assert.equal(nodeVersionOk('20.11.0'), true);
  assert.equal(nodeVersionOk('22.0.0'), true);
  assert.equal(nodeVersionOk('18.19.0'), false);
});
