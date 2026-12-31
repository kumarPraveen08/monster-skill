// Sets up the managed Python and the locked Python packages with the pinned uv.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { layout, REPO_ROOT } from './paths.mjs';

export const AUDIO_PROJECT = path.join(REPO_ROOT, 'audio');

export function uvEnv(env = process.env) {
  const dirs = layout(env);
  return {
    ...env,
    UV_PYTHON_INSTALL_DIR: dirs.python,
    UV_PROJECT_ENVIRONMENT: dirs.venv,
    UV_CACHE_DIR: path.join(dirs.cache, 'uv'),
    UV_PYTHON_PREFERENCE: 'only-managed',
    UV_NO_CONFIG: '1',
  };
}

export function venvPython(env = process.env) {
  const { venv } = layout(env);
  return process.platform === 'win32' ? path.join(venv, 'Scripts', 'python.exe') : path.join(venv, 'bin', 'python');
}

export function syncPython(uvBin, { env = process.env, extraArgs = [] } = {}) {
  const res = spawnSync(uvBin, ['sync', '--frozen', '--no-dev', '--project', AUDIO_PROJECT, ...extraArgs], {
    env: uvEnv(env),
    stdio: 'inherit',
  });
  if (res.status !== 0) throw new Error(`uv sync failed (exit ${res.status ?? res.error})`);
}

export function pythonVersion(env = process.env) {
  const py = venvPython(env);
  if (!fs.existsSync(py)) return null;
  const res = spawnSync(py, ['-c', 'import sys; print("%d.%d.%d" % sys.version_info[:3])'], { encoding: 'utf8' });
  return res.status === 0 ? res.stdout.trim() : null;
}

export function requiredPython() {
  return fs.readFileSync(path.join(AUDIO_PROJECT, '.python-version'), 'utf8').trim();
}
