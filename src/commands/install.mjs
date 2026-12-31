import fs from 'node:fs';
import path from 'node:path';
import { installTool } from '../lib/tools.mjs';
import { loadManifest } from '../lib/manifest.mjs';
import { claudeSkillsDir, layout, REPO_ROOT } from '../lib/paths.mjs';
import { linkSkill, inspectLink } from '../lib/links.mjs';
import { syncPython } from '../lib/python.mjs';
import { readState, writeState } from '../lib/state.mjs';
import { confirm } from '../lib/ui.mjs';
import { runDoctor, printReport } from './doctor.mjs';

const MIN_NODE = [20, 11];

export function nodeVersionOk(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
}

/** The skills this repo ships, as { name, dir }. Link names are the folder names. */
export function repoSkills(root = REPO_ROOT) {
  const dir = path.join(root, 'skills');
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'SKILL.md')))
    .map((d) => ({ name: d.name, dir: path.join(dir, d.name) }));
}

export async function install(flags = {}, { env = process.env, log = console.log, askReplace = confirm } = {}) {
  if (!nodeVersionOk()) throw new Error(`Node.js ${MIN_NODE.join('.')} or newer is needed; this is ${process.versions.node}. Get it from https://nodejs.org`);
  if (!fs.existsSync(path.join(REPO_ROOT, 'node_modules', 'remotion'))) {
    throw new Error(`The Node packages are not installed. Run this first, in ${REPO_ROOT}:\n  npm ci`);
  }
  const manifest = loadManifest();
  const dirs = layout(env);
  const previous = readState(env);
  const state = {
    version: JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')).version,
    root: REPO_ROOT,
    home: dirs.home,
    installedAt: new Date().toISOString(),
    tools: {},
    links: [],
  };

  log(`monster-skill files go in ${dirs.home}`);
  const tools = { ...manifest.tools };
  if (flags['skip-browser']) delete tools['chrome-headless-shell'];
  for (const name of Object.keys(tools)) {
    const res = await installTool(manifest, name, { env, log: (m) => log(`  ${m}`) });
    state.tools[name] = { version: res.artifact.version, sha256: res.artifact.sha256, bin: res.binPath };
  }

  if (!flags['skip-python']) {
    log('Setting up Python and the locked Python packages');
    syncPython(state.tools.uv.bin, { env });
  }

  const skillsDir = claudeSkillsDir(env);
  const recorded = new Map((previous?.links ?? []).map((l) => [path.resolve(l.path), l]));
  for (const skill of repoSkills()) {
    const linkPath = path.join(skillsDir, skill.name);
    const found = inspectLink(linkPath, skill.dir);
    // A link that an earlier install made (for example before the repo moved) is ours to refresh.
    const madeByUs = recorded.has(path.resolve(linkPath)) && (found.kind === 'broken-link' || found.kind === 'other-link');
    const res = await linkSkill({
      target: skill.dir,
      linkPath,
      force: Boolean(flags.force) || madeByUs,
      askReplace,
    });
    if (res.action === 'skipped') {
      log(`  Skipped the "${skill.name}" skill: ${res.reason}. Run install again with --force to replace it (a backup is kept).`);
    } else {
      log(`  Skill "${skill.name}": ${res.action}${res.backup ? ` (old one moved to ${res.backup})` : ''}`);
      state.links.push({ path: linkPath, target: skill.dir });
    }
  }

  await writeState(state, env);
  log('Install finished. Checking the setup:');
  const report = runDoctor({ env });
  printReport(report, log);
  return { state, report };
}
