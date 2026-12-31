import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { extractArchive, safeJoin } from '../src/lib/extract.mjs';
import { FIXTURES, tempDir, exists } from './helpers.mjs';

test('safeJoin refuses paths that leave the folder', () => {
  const root = tempDir();
  assert.throws(() => safeJoin(root, '../x'), /escapes/);
  assert.throws(() => safeJoin(root, 'a/../../x'), /escapes/);
  assert.throws(() => safeJoin(root, '/etc/passwd'), /absolute/);
  assert.throws(() => safeJoin(root, 'C:\\Windows\\x'), /absolute/);
  assert.equal(safeJoin(root, 'a/b.txt'), path.join(root, 'a', 'b.txt'));
});

for (const name of ['fake-tool.zip', 'fake-tool.tar.gz']) {
  test(`unpacks ${name} and keeps the executable bit`, async () => {
    const dest = tempDir();
    await extractArchive(path.join(FIXTURES, name), dest);
    const tool = path.join(dest, 'fake-tool', 'tool');
    assert.match(fs.readFileSync(tool, 'utf8'), /fake-tool/);
    if (process.platform !== 'win32') assert.ok(fs.statSync(tool).mode & 0o100);
  });
}

test('a zip entry with ".." is refused', async () => {
  const parent = tempDir();
  const dest = path.join(parent, 'inner');
  await assert.rejects(extractArchive(path.join(FIXTURES, 'evil-traversal.zip'), dest), /escapes|invalid relative path/);
  assert.equal(exists(path.join(parent, 'escaped.txt')), false);
});

test('a zip entry that is a link is refused', async () => {
  const dest = tempDir();
  await assert.rejects(extractArchive(path.join(FIXTURES, 'evil-link.zip'), dest), /link/);
  assert.equal(exists(path.join(dest, 'link')), false);
});
