// Unpacks .zip and .tar.gz archives into a folder, refusing entries that
// would land outside it (absolute paths, "..", or links).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';

export function safeJoin(root, entryName) {
  const normalized = entryName.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Archive entry has an absolute path: ${entryName}`);
  }
  const target = path.resolve(root, normalized);
  const rel = path.relative(root, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Archive entry escapes the target folder: ${entryName}`);
  }
  return target;
}

function openZip(archive) {
  return new Promise((resolve, reject) => {
    yauzl.open(archive, { lazyEntries: true, autoClose: false }, (err, zip) => (err ? reject(err) : resolve(zip)));
  });
}

async function extractZip(archive, dest) {
  const zip = await openZip(archive);
  try {
    for await (const entry of zip.eachEntry()) {
      const target = safeJoin(dest, entry.fileName);
      const mode = (entry.externalFileAttributes >>> 16) & 0o177777;
      const type = mode & 0o170000;
      if (type === 0o120000) throw new Error(`Archive contains a link, which is not allowed: ${entry.fileName}`);
      if (entry.fileName.endsWith('/')) {
        await fsp.mkdir(target, { recursive: true });
        continue;
      }
      await fsp.mkdir(path.dirname(target), { recursive: true });
      const stream = await new Promise((resolve, reject) => {
        zip.openReadStream(entry, (err, s) => (err ? reject(err) : resolve(s)));
      });
      await pipeline(stream, fs.createWriteStream(target));
      const perm = mode & 0o777;
      if (perm && process.platform !== 'win32') await fsp.chmod(target, perm);
    }
  } finally {
    zip.close();
  }
}

// On Windows use the system's bsdtar, not a Git-for-Windows GNU tar that reads "C:" as a host name.
const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';

function listTar(archive) {
  const res = spawnSync(TAR, ['-tzvf', archive], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0) throw new Error(`Could not read ${archive}: ${res.stderr || res.error}`);
  return res.stdout.split(/\r?\n/).filter(Boolean);
}

async function extractTarGz(archive, dest) {
  // Check every entry before unpacking anything.
  const listing = spawnSync(TAR, ['-tzf', archive], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (listing.status !== 0) throw new Error(`Could not read ${archive}: ${listing.stderr || listing.error}`);
  for (const name of listing.stdout.split(/\r?\n/).filter(Boolean)) safeJoin(dest, name);
  for (const line of listTar(archive)) {
    if (line.startsWith('l') || line.startsWith('h')) throw new Error(`Archive contains a link, which is not allowed: ${line}`);
  }
  await fsp.mkdir(dest, { recursive: true });
  const res = spawnSync(TAR, ['-xzf', archive, '-C', dest], { encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`Could not unpack ${archive}: ${res.stderr || res.error}`);
}

export async function extractArchive(archive, dest) {
  await fsp.mkdir(dest, { recursive: true });
  if (archive.endsWith('.zip')) return extractZip(archive, dest);
  if (archive.endsWith('.tar.gz') || archive.endsWith('.tgz')) return extractTarGz(archive, dest);
  throw new Error(`Unknown archive type: ${archive}`);
}
