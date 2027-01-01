import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { REPO_ROOT } from '../src/lib/paths.mjs';

const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'install', 'manifest.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package-lock.json'), 'utf8'));

test('every pinned download uses https, one version and a SHA-256', () => {
  for (const [name, tool] of Object.entries(manifest.tools)) {
    for (const [key, a] of Object.entries(tool.artifacts)) {
      assert.match(a.url, /^https:\/\//, `${name} ${key}`);
      assert.ok(a.url.includes(tool.version), `${name} ${key} URL must contain ${tool.version}`);
      assert.match(a.sha256, /^[0-9a-f]{64}$/, `${name} ${key}`);
      assert.ok(a.bin && !a.bin.includes('..'), `${name} ${key}`);
    }
  }
});

test('the browser matches the version Remotion is tested with', () => {
  const v = fs.readFileSync(path.join(REPO_ROOT, 'node_modules', '@remotion', 'renderer', 'dist', 'browser', 'chrome-version.js'), 'utf8').match(/TESTED_VERSION = '([^']+)'/)[1];
  assert.equal(manifest.tools['chrome-headless-shell'].version, v);
});

test('Node dependencies are pinned exactly and locked with integrity hashes', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  for (const [name, v] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    assert.match(v, /^\d+\.\d+\.\d+$/, `${name} must be an exact version`);
  }
  for (const [p, entry] of Object.entries(lock.packages)) {
    if (p && !entry.link) assert.ok(entry.integrity, `${p} has no integrity hash`);
  }
});

test('Python packages are locked with hashes', () => {
  const uvLock = fs.readFileSync(path.join(REPO_ROOT, 'audio', 'uv.lock'), 'utf8');
  assert.match(uvLock, /sha256:[0-9a-f]{64}/);
  assert.equal(fs.readFileSync(path.join(REPO_ROOT, 'audio', '.python-version'), 'utf8').trim(), '3.12');
});
