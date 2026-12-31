// The style quality gate: each style renders the shared sample spec like its stored reference frames.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { builtInCatalog } from '../../src/styles/catalog.mjs';
import { GOLDEN_DIR, renderReference } from '../../src/styles/gate.mjs';
import { browserMissing, frameDifference } from './helpers.mjs';

const missing = browserMissing();
const skip = missing ? `render tests need the browser: ${missing}` : false;

// Same machine, same frames; across systems text edges and software 3D shift a little.
// A changed style moves far more than this; font smoothing on macOS and Windows moves a little.
const LIMITS = { '2d': { mean: 2.5, over: 0.025 }, '3d': { mean: 3, over: 0.04 } };

for (const style of builtInCatalog().styles) {
  test(`${style.name} renders like its reference frames`, { skip }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `style-${style.id}-`));
    const limit = style.kind === '2d' ? LIMITS['2d'] : LIMITS['3d'];
    for (const { file, frame } of await renderReference(style.id, dir)) {
      const d = frameDifference(file, path.join(GOLDEN_DIR, style.id, `${frame}.png`));
      assert.ok(d.mean <= limit.mean && d.over <= limit.over, `${style.id} frame ${frame}: mean ${d.mean.toFixed(3)}, strongly changed ${(d.over * 100).toFixed(2)}%`);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
}
