// Links the repo's skills into Claude Code's skills folder without ever
// replacing something that isn't ours unless the person says yes.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

export function realpathOrNull(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return null;
  }
}

/** What sits at linkPath: 'missing' | 'ours' | 'other-link' | 'broken-link' | 'directory' | 'file' */
export function inspectLink(linkPath, target) {
  let st;
  try {
    st = fs.lstatSync(linkPath);
  } catch {
    return { kind: 'missing' };
  }
  const real = realpathOrNull(linkPath);
  const ours = realpathOrNull(target);
  if (real && ours && real === ours) return { kind: 'ours' };
  if (st.isSymbolicLink()) {
    const points = fs.readlinkSync(linkPath);
    return real ? { kind: 'other-link', points } : { kind: 'broken-link', points };
  }
  return { kind: st.isDirectory() ? 'directory' : 'file' };
}

export async function makeLink(target, linkPath) {
  await fsp.mkdir(path.dirname(linkPath), { recursive: true });
  // A junction needs no admin rights or Developer Mode on Windows.
  await fsp.symlink(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
}

/**
 * Link one skill. askReplace(description) decides about anything not ours.
 * Returns { linkPath, action } where action is linked | kept | replaced | skipped.
 */
export async function linkSkill({ target, linkPath, askReplace, force = false }) {
  const found = inspectLink(linkPath, target);
  if (found.kind === 'ours') return { linkPath, target, action: 'kept' };
  if (found.kind === 'missing') {
    await makeLink(target, linkPath);
    return { linkPath, target, action: 'linked' };
  }
  const what = {
    'other-link': `a link to ${found.points}`,
    'broken-link': `a broken link to ${found.points}`,
    directory: 'a folder',
    file: 'a file',
  }[found.kind];
  const yes = force || (await askReplace(`${linkPath} already exists (${what}). Replace it with monster-skill's skill? The old one is kept as a backup.`));
  if (!yes) return { linkPath, target, action: 'skipped', reason: `${linkPath} already exists (${what})` };
  let backup = null;
  if (found.kind === 'directory' || found.kind === 'file') {
    backup = `${linkPath}.backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    await fsp.rename(linkPath, backup);
  } else {
    await fsp.unlink(linkPath);
  }
  await makeLink(target, linkPath);
  return { linkPath, target, action: 'replaced', backup };
}
