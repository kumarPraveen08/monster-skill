// Installs the pinned tools from install/manifest.json into MONSTER_HOME/tools.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { downloadVerified } from './download.mjs';
import { extractArchive } from './extract.mjs';
import { artifactFor } from './manifest.mjs';
import { layout, platformKey } from './paths.mjs';

const MARKER = '.monster-installed.json';

export function toolDir(name, version, env = process.env) {
  return path.join(layout(env).tools, name, version);
}

/** Returns { ok, binPath, reason } for one tool on this machine. */
export function toolStatus(manifest, name, env = process.env, key = platformKey()) {
  const artifact = artifactFor(manifest, name, key);
  if (!artifact) return { ok: false, unsupported: true, reason: `${name} has no pinned build for ${key}` };
  const dir = toolDir(name, artifact.version, env);
  const binPath = path.join(dir, artifact.bin);
  let marker;
  try {
    marker = JSON.parse(fs.readFileSync(path.join(dir, MARKER), 'utf8'));
  } catch {
    return { ok: false, binPath, artifact, reason: `${name} ${artifact.version} is not installed` };
  }
  if (marker.sha256 !== artifact.sha256) return { ok: false, binPath, artifact, reason: `${name} was installed from a different file than the pinned one` };
  if (!fs.existsSync(binPath)) return { ok: false, binPath, artifact, reason: `${name} files are missing (${binPath})` };
  return { ok: true, binPath, artifact };
}

export async function installTool(manifest, name, { env = process.env, log = () => {}, key = platformKey() } = {}) {
  const status = toolStatus(manifest, name, env, key);
  if (status.unsupported) throw new Error(status.reason);
  if (status.ok) {
    log(`${name} ${status.artifact.version} already installed`);
    return status;
  }
  const { artifact } = status;
  const dirs = layout(env);
  const fileName = path.basename(new URL(artifact.url).pathname);
  const archive = path.join(dirs.downloads, `${name}-${artifact.version}-${fileName}`);
  log(`Downloading ${name} ${artifact.version} (pinned, SHA-256 checked)`);
  await downloadVerified(artifact.url, artifact.sha256, archive);
  const dir = toolDir(name, artifact.version, env);
  const staging = `${dir}.staging-${process.pid}`;
  await fsp.rm(staging, { recursive: true, force: true });
  try {
    await extractArchive(archive, staging);
    await fsp.writeFile(path.join(staging, MARKER), JSON.stringify({ name, version: artifact.version, sha256: artifact.sha256, url: artifact.url }, null, 2));
    await fsp.rm(dir, { recursive: true, force: true });
    await fsp.mkdir(path.dirname(dir), { recursive: true });
    await fsp.rename(staging, dir);
  } catch (err) {
    await fsp.rm(staging, { recursive: true, force: true });
    throw err;
  } finally {
    await fsp.rm(archive, { force: true });
  }
  const done = toolStatus(manifest, name, env, key);
  if (!done.ok) throw new Error(`Installed ${name} but it does not check out: ${done.reason}`);
  if (process.platform !== 'win32') await fsp.chmod(done.binPath, 0o755);
  log(`Installed ${name} ${artifact.version}`);
  return done;
}
