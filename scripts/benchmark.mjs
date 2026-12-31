// Times draft and final renders of 30 s and 60 s videos with no graphics card, from a cold cache.
//   node scripts/benchmark.mjs [--styles=flat-space-explainer,low-poly-retro-3d] [--lengths=30,60]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { renderSpec } from '../src/render/render.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const styles = (args.styles ?? 'flat-space-explainer,low-poly-retro-3d').split(',');
const lengths = (args.lengths ?? '30,60').split(',').map(Number);

function specFor(style, seconds) {
  const kinds = [
    (i) => [{ type: 'text', text: `Point ${i + 1}`, y: 0.3, size: 0.09 }, { type: 'text', text: 'A short line under it', y: 0.42, size: 0.05 }],
    (i) => [{ type: 'chart', chart: 'big-number', data: [{ value: 120 * (i + 1) }], y: 0.32, animations: [{ preset: 'count-up', duration: 1.5 }] }],
    () => [{ type: 'chart', chart: 'bar', y: 0.55, width: 0.8, height: 0.3, data: [3, 5, 4, 8].map((v, k) => ({ label: `Q${k + 1}`, value: v })) }, { type: 'text', text: 'Growth', y: 0.25, size: 0.07 }],
    () => [{ type: 'character', character: 'guide', pose: 'wave', say: 'Hello!', x: 0.4, y: 0.55, width: 0.35, height: 0.3 }, { type: 'text', text: 'Say hi', y: 0.22, size: 0.07 }],
  ];
  const n = Math.round(seconds / 3);
  return {
    version: 1,
    title: `bench ${style} ${seconds}s`,
    canvas: { aspect: '9:16', fps: 30, safeArea: 'shorts' },
    defaults: { style },
    scenes: Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, duration: seconds / n, layers: kinds[i % kinds.length](i) })),
  };
}

const rows = [];
for (const style of styles) {
  for (const seconds of lengths) {
    for (const draft of [true, false]) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monster-bench-'));
      const t0 = Date.now();
      const res = await renderSpec(specFor(style, seconds), { out: path.join(dir, 'v.mp4'), draft, strip: false, silent: true, sceneCacheDir: path.join(dir, 'cache') });
      const s = (Date.now() - t0) / 1000;
      rows.push({ style, seconds, mode: draft ? 'draft' : 'final', size: `${res.width}x${res.height}`, took: s });
      console.log(`${style} ${seconds}s ${draft ? 'draft' : 'final'} ${res.width}x${res.height}: ${s.toFixed(1)}s`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}
console.log(JSON.stringify({ machine: `${os.cpus().length} x ${os.cpus()[0]?.model ?? 'CPU'}, ${Math.round(os.totalmem() / 2 ** 30)} GB, ${process.platform}`, rows }));
