import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ffmpegInfo } from '../lib/ffmpeg.mjs';
import { missingLibraries, installCommand } from '../lib/linux-libs.mjs';
import { inspectLink } from '../lib/links.mjs';
import { loadManifest } from '../lib/manifest.mjs';
import { REPO_ROOT, platformKey } from '../lib/paths.mjs';
import { pythonVersion, requiredPython } from '../lib/python.mjs';
import { readState } from '../lib/state.mjs';
import { toolStatus } from '../lib/tools.mjs';

const INSTALL = `node "${path.join(REPO_ROOT, 'bin', 'monster.mjs')}" install`;

const FONTS = [
  ['@fontsource/inter', 'files/inter-latin-400-normal.woff2', 'Inter (Latin text)'],
  ['@fontsource/noto-sans-devanagari', 'files/noto-sans-devanagari-devanagari-400-normal.woff2', 'Noto Sans Devanagari (Hindi text)'],
];

function check(name, fn) {
  try {
    return { name, ...fn() };
  } catch (err) {
    return { name, ok: false, detail: err.message, fix: INSTALL };
  }
}

export function runDoctor({ env = process.env } = {}) {
  const manifest = loadManifest();
  const results = [];
  const [major, minor] = process.versions.node.split('.').map(Number);

  results.push(check('Node.js', () => (major > 20 || (major === 20 && minor >= 11)
    ? { ok: true, detail: process.versions.node }
    : { ok: false, detail: `${process.versions.node} is too old`, fix: 'Install Node.js 20.11 or newer from https://nodejs.org' })));

  results.push(check('Node packages', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    const missing = Object.entries(pkg.dependencies).filter(([name, version]) => {
      try {
        // Read the installed package.json directly: some packages don't export it.
        return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'node_modules', ...name.split('/'), 'package.json'), 'utf8')).version !== version;
      } catch {
        return true;
      }
    });
    return missing.length
      ? { ok: false, detail: `missing or wrong version: ${missing.map(([n]) => n).join(', ')}`, fix: `cd "${REPO_ROOT}" && npm ci` }
      : { ok: true, detail: `remotion ${pkg.dependencies.remotion}` };
  }));

  for (const name of Object.keys(manifest.tools)) {
    results.push(check(name, () => {
      const s = toolStatus(manifest, name, env);
      if (s.unsupported) return { ok: false, detail: s.reason, fix: `${platformKey()} is not supported yet` };
      if (!s.ok) return { ok: false, detail: s.reason, fix: INSTALL };
      const v = spawnSync(s.binPath, ['--version'], { encoding: 'utf8' });
      if (v.status !== 0) return { ok: false, detail: `${s.binPath} would not start`, fix: name === 'chrome-headless-shell' && process.platform === 'linux' ? 'See "Browser libraries" below' : INSTALL };
      return { ok: true, detail: v.stdout.trim().split('\n')[0] };
    }));
  }

  results.push(check('Python', () => {
    const want = requiredPython();
    const have = pythonVersion(env);
    if (!have) return { ok: false, detail: 'the managed Python is not set up', fix: INSTALL };
    if (!have.startsWith(`${want}.`) && have !== want) return { ok: false, detail: `found ${have}, need ${want}`, fix: INSTALL };
    return { ok: true, detail: `${have} (managed by uv, separate from any system Python)` };
  }));

  results.push(check('FFmpeg', () => {
    const f = ffmpegInfo();
    return f.ok ? { ok: true, detail: `${f.version} (bundled with Remotion)` } : { ok: false, detail: f.reason, fix: `cd "${REPO_ROOT}" && npm ci` };
  }));

  results.push(check('Fonts', () => {
    const require = createRequire(path.join(REPO_ROOT, 'package.json'));
    const missing = FONTS.filter(([pkg, file]) => {
      try {
        return !fs.existsSync(path.join(path.dirname(require.resolve(`${pkg}/package.json`)), file));
      } catch {
        return true;
      }
    });
    return missing.length
      ? { ok: false, detail: `missing ${missing.map((f) => f[2]).join(', ')}`, fix: `cd "${REPO_ROOT}" && npm ci` }
      : { ok: true, detail: FONTS.map((f) => f[2]).join(', ') };
  }));

  if (process.platform === 'linux') {
    results.push(check('Browser libraries', () => {
      const s = toolStatus(manifest, 'chrome-headless-shell', env);
      if (!s.ok) return { ok: false, detail: 'checked once the browser is installed', fix: INSTALL };
      const { checked, missing } = missingLibraries(s.binPath);
      if (!checked) return { ok: true, detail: 'could not run ldd; skipped' };
      if (!missing.length) return { ok: true, detail: 'all present' };
      const cmd = installCommand(missing);
      return { ok: false, detail: `missing ${missing.join(', ')}`, fix: cmd ?? `Install the packages that provide: ${missing.join(', ')}` };
    }));
  }

  results.push(check('Claude Code skill', () => {
    const state = readState(env);
    if (!state) return { ok: false, detail: 'monster-skill is not installed', fix: INSTALL };
    if (!state.links.length) return { ok: false, detail: 'no skill was linked', fix: `${INSTALL} --force` };
    const bad = state.links.filter((l) => inspectLink(l.path, path.join(REPO_ROOT, path.relative(state.root, l.target))).kind !== 'ours');
    if (state.root !== REPO_ROOT) return { ok: false, detail: `installed from ${state.root}, but this copy is at ${REPO_ROOT}`, fix: INSTALL };
    return bad.length
      ? { ok: false, detail: `not linked: ${bad.map((l) => l.path).join(', ')}`, fix: INSTALL }
      : { ok: true, detail: state.links.map((l) => l.path).join(', ') };
  }));

  // Optional: never fails the check, only says whether /video has a voice to write in.
  results.push(check('YouTube voice file', () => {
    const file = path.join(env.MONSTER_YOUTUBE_DIR ?? path.join(os.homedir(), '.claude', 'youtube'), 'voice.md');
    return { ok: true, detail: fs.existsSync(file) ? file : 'not set up (optional); run: monster voice-file' };
  }));

  return { ok: results.every((r) => r.ok), results };
}

export function printReport(report, log = console.log) {
  for (const r of report.results) {
    log(`${r.ok ? '  ok ' : '  !! '} ${r.name}: ${r.detail}`);
    if (!r.ok && r.fix) log(`        fix: ${r.fix}`);
  }
  log(report.ok ? 'Everything is ready.' : 'Some checks failed. Each one above shows its fix.');
}

export function doctor(flags = {}, { env = process.env, log = console.log } = {}) {
  const report = runDoctor({ env });
  if (flags.json) log(JSON.stringify(report, null, 2));
  else printReport(report, log);
  return report;
}
