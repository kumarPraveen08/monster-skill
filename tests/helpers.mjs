import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { sha256File } from '../src/lib/download.mjs';

export const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const KEYS = ['linux-x64', 'linux-arm64', 'darwin-x64', 'darwin-arm64', 'win32-x64', 'win32-arm64'];

export function tempDir(prefix = 'monster-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** A manifest whose tools are tiny local fixture archives, for every platform. */
export async function fixtureManifest(dir, { badSha = false } = {}) {
  const tgz = path.join(FIXTURES, 'fake-tool.tar.gz');
  const zip = path.join(FIXTURES, 'fake-tool.zip');
  const entry = (file, sha) => Object.fromEntries(KEYS.map((k) => [k, { url: pathToFileURL(file).href, sha256: badSha ? '0'.repeat(64) : sha, bin: 'fake-tool/tool' }]));
  const manifest = {
    tools: {
      uv: { version: '0.0.1-test', artifacts: entry(tgz, await sha256File(tgz)) },
      'chrome-headless-shell': { version: '0.0.1-test', artifacts: entry(zip, await sha256File(zip)) },
    },
  };
  const file = path.join(dir, 'manifest.json');
  fs.writeFileSync(file, JSON.stringify(manifest));
  return file;
}

export function exists(p) {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
}
