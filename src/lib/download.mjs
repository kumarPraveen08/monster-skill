// Downloads a pinned file and refuses it unless its SHA-256 matches.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

export class ChecksumError extends Error {
  constructor(url, expected, actual) {
    super(`Checksum mismatch for ${url}\n  expected ${expected}\n  got      ${actual}\nThe file was deleted. Try again; if it keeps happening, the download source changed and the manifest needs review.`);
    this.name = 'ChecksumError';
  }
}

export async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

async function openSource(url) {
  if (url.startsWith('file:')) return fs.createReadStream(fileURLToPath(url));
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`Download failed for ${url}: HTTP ${res.status}`);
  return Readable.fromWeb(res.body);
}

/**
 * Download url to dest, checking SHA-256 while streaming. On mismatch the
 * partial file is removed and a ChecksumError is thrown. Writes atomically.
 */
export async function downloadVerified(url, expectedSha256, dest, { onProgress } = {}) {
  if (!/^[0-9a-f]{64}$/.test(expectedSha256)) throw new Error(`Bad pinned SHA-256 for ${url}`);
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part-${process.pid}`;
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  const source = await openSource(url);
  source.on('data', (chunk) => {
    hash.update(chunk);
    bytes += chunk.length;
    onProgress?.(bytes);
  });
  try {
    await pipeline(source, fs.createWriteStream(tmp));
  } catch (err) {
    await fsp.rm(tmp, { force: true });
    throw err;
  }
  const actual = hash.digest('hex');
  if (actual !== expectedSha256) {
    await fsp.rm(tmp, { force: true });
    throw new ChecksumError(url, expectedSha256, actual);
  }
  await fsp.rename(tmp, dest);
  return { path: dest, bytes, sha256: actual };
}
