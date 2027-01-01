// A record of what install did, so doctor can check it and uninstall can undo it.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { layout } from './paths.mjs';

export function readState(env = process.env) {
  try {
    return JSON.parse(fs.readFileSync(layout(env).state, 'utf8'));
  } catch {
    return null;
  }
}

export async function writeState(state, env = process.env) {
  const file = layout(env).state;
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, `${JSON.stringify(state, null, 2)}\n`);
}
