import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { inspectLink } from '../lib/links.mjs';
import { layout } from '../lib/paths.mjs';
import { readState } from '../lib/state.mjs';
import { confirm } from '../lib/ui.mjs';

/** Everything uninstall would remove, as { kind, path }. Only links that point at our skills count. */
export function plan(env = process.env) {
  const dirs = layout(env);
  const state = readState(env);
  const items = [];
  for (const link of state?.links ?? []) {
    const found = inspectLink(link.path, link.target);
    if (found.kind === 'ours' || (found.kind === 'broken-link' && found.points === link.target)) items.push({ kind: 'skill link', path: link.path });
  }
  for (const [kind, p] of [
    ['tools (uv, browser)', dirs.tools],
    ['managed Python', dirs.python],
    ['Python packages', dirs.venv],
    ['voice models', dirs.models],
    ['saved voices', `${dirs.home}/voices`],
    ['render and download caches', dirs.cache],
    ['partial downloads', dirs.downloads],
    ['install record', dirs.state],
  ]) {
    if (fs.existsSync(p)) items.push({ kind, path: p });
  }
  if (fs.existsSync(dirs.home)) items.push({ kind: 'monster-skill folder', path: dirs.home });
  return items;
}

async function rmrf(p) {
  // Read-only files (uv's Python, model caches) need write permission before removal on some systems.
  await fsp.rm(p, { recursive: true, force: true, maxRetries: 3 }).catch(async () => {
    for (const entry of await fsp.readdir(p, { recursive: true })) await fsp.chmod(`${p}/${entry}`, 0o700).catch(() => {});
    await fsp.rm(p, { recursive: true, force: true, maxRetries: 3 });
  });
}

export async function uninstall(flags = {}, { env = process.env, log = console.log, ask = confirm } = {}) {
  const items = plan(env);
  if (!items.length) {
    log('Nothing to remove: monster-skill is not installed here.');
    return { removed: [], left: [] };
  }
  log('This will remove:');
  for (const item of items) log(`  ${item.kind}: ${item.path}`);
  log('The repo folder itself and its node_modules stay; delete the folder yourself if you want them gone.');
  const yes = flags.yes || (await ask('Remove these?'));
  if (!yes) {
    log('Nothing removed.');
    return { removed: [], left: items };
  }
  for (const item of items) {
    if (item.kind === 'skill link') await fsp.unlink(item.path).catch(() => fsp.rm(item.path, { recursive: true, force: true }));
    else await rmrf(item.path);
  }
  const left = items.filter((i) => {
    try {
      fs.lstatSync(i.path);
      return true;
    } catch {
      return false;
    }
  });
  if (left.length) {
    log('Could not remove:');
    for (const i of left) log(`  ${i.path}`);
  } else log('monster-skill is uninstalled.');
  return { removed: items.filter((i) => !left.includes(i)), left };
}
