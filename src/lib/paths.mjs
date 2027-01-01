// Where monster-skill keeps its files. Everything it writes outside the repo
// lives under one folder (MONSTER_HOME), plus the skill links it records.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function monsterHome(env = process.env) {
  if (env.MONSTER_HOME) return path.resolve(env.MONSTER_HOME);
  return path.join(os.homedir(), '.monster-skill');
}

export function claudeSkillsDir(env = process.env) {
  if (env.CLAUDE_SKILLS_DIR) return path.resolve(env.CLAUDE_SKILLS_DIR);
  const configDir = env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR) : path.join(os.homedir(), '.claude');
  return path.join(configDir, 'skills');
}

export function platformKey(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}

export function layout(env = process.env) {
  const home = monsterHome(env);
  return {
    home,
    tools: path.join(home, 'tools'),
    python: path.join(home, 'python'),
    venv: path.join(home, 'venv'),
    models: path.join(home, 'models'),
    cache: path.join(home, 'cache'),
    styles: path.join(home, 'styles'),
    downloads: path.join(home, 'downloads'),
    state: path.join(home, 'state.json'),
  };
}
