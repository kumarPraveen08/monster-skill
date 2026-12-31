import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { ChecksumError, downloadVerified, sha256File } from '../src/lib/download.mjs';
import { FIXTURES, tempDir, exists } from './helpers.mjs';

const src = path.join(FIXTURES, 'fake-tool.zip');

test('a file with the pinned SHA-256 is kept', async () => {
  const dest = path.join(tempDir(), 'out.zip');
  const res = await downloadVerified(pathToFileURL(src).href, await sha256File(src), dest);
  assert.equal(res.sha256, await sha256File(dest));
  assert.ok(fs.statSync(dest).size > 0);
});

test('a file with the wrong SHA-256 is refused and deleted', async () => {
  const dir = tempDir();
  const dest = path.join(dir, 'out.zip');
  await assert.rejects(downloadVerified(pathToFileURL(src).href, 'a'.repeat(64), dest), ChecksumError);
  assert.equal(exists(dest), false);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('a malformed pinned hash is refused before downloading', async () => {
  await assert.rejects(downloadVerified(pathToFileURL(src).href, 'not-a-hash', path.join(tempDir(), 'x')), /Bad pinned SHA-256/);
});
