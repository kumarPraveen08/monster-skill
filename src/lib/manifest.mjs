import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, platformKey } from './paths.mjs';

export function loadManifest(file = process.env.MONSTER_MANIFEST || path.join(REPO_ROOT, 'install', 'manifest.json')) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function artifactFor(manifest, toolName, key = platformKey()) {
  const tool = manifest.tools[toolName];
  if (!tool) throw new Error(`Unknown tool in manifest: ${toolName}`);
  const artifact = tool.artifacts[key];
  return artifact ? { ...artifact, version: tool.version, name: toolName } : null;
}
