// Runs the YouTube tools in youtube/tools (from youtube-agent-skill by Jake Schincariol,
// MIT License) with monster's own Python. They need nothing beyond the standard library.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../lib/paths.mjs';
import { venvPython } from '../lib/python.mjs';

export const YOUTUBE_DIR = path.join(REPO_ROOT, 'youtube');
export const TOOLS = ['hookscore', 'title', 'chapters', 'deadair', 'retention', 'swipe'];

/** monster's managed Python, or a system Python 3 before `monster install` has run. */
export function toolPython(env = process.env) {
  const managed = venvPython(env);
  if (fs.existsSync(managed)) return managed;
  for (const cmd of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    const r = spawnSync(cmd, ['-c', 'import sys; print(sys.version_info[0])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === '3') return cmd;
  }
  throw new Error('No Python 3 found. Run: monster install');
}

/** Run a tool with --json and return what it printed, parsed. */
export function runTool(name, args = [], { env = process.env } = {}) {
  if (!TOOLS.includes(name)) throw new Error(`Unknown YouTube tool "${name}"`);
  const script = path.join(YOUTUBE_DIR, 'tools', `${name}.py`);
  const r = spawnSync(toolPython(env), ['-I', '-X', 'utf8', script, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...env, PYTHONIOENCODING: 'utf-8' },
    maxBuffer: 32 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  const out = (r.stdout ?? '').trim();
  try {
    return JSON.parse(out);
  } catch {
    const why = (out || r.stderr || '').trim().split('\n').slice(-3).join(' ');
    throw new Error(`${name} couldn't read that: ${why || `exit code ${r.status}`}`);
  }
}
