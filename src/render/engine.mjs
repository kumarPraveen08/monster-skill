// Bundles the Remotion composition once per engine version and opens the pinned browser.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, selectComposition } from '@remotion/renderer';
import { loadManifest } from '../lib/manifest.mjs';
import { layout, REPO_ROOT } from '../lib/paths.mjs';
import { toolStatus } from '../lib/tools.mjs';

// Slow machines (and software 3D such as the globe) can take a while to load a frame's first render.
export const RENDER_TIMEOUT = Number(process.env.MONSTER_RENDER_TIMEOUT) || 120000;

export const ENGINE_DIR = path.join(REPO_ROOT, 'engine');

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? listFiles(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

/** A hash of the engine code and the locked packages: any change re-bundles and invalidates cached scenes. */
export function engineVersion() {
  const h = crypto.createHash('sha256');
  for (const f of listFiles(ENGINE_DIR).sort()) {
    h.update(path.relative(ENGINE_DIR, f).replace(/\\/g, '/'));
    h.update(fs.readFileSync(f));
  }
  h.update(fs.readFileSync(path.join(REPO_ROOT, 'package-lock.json')));
  return h.digest('hex').slice(0, 16);
}

export async function getBundle({ env = process.env, log = () => {} } = {}) {
  const version = engineVersion();
  const outDir = path.join(layout(env).cache, 'bundle', version);
  if (fs.existsSync(path.join(outDir, 'index.html'))) return { serveUrl: outDir, version };
  log('Preparing the render engine (once per version)');
  const tmp = `${outDir}.tmp-${process.pid}`;
  await fsp.rm(tmp, { recursive: true, force: true });
  await bundle({ entryPoint: path.join(ENGINE_DIR, 'index.jsx'), outDir: tmp, enableCaching: false });
  await fsp.rm(outDir, { recursive: true, force: true });
  await fsp.rename(tmp, outDir);
  return { serveUrl: outDir, version };
}

export function browserExecutable(env = process.env) {
  if (env.MONSTER_BROWSER) return env.MONSTER_BROWSER;
  const s = toolStatus(loadManifest(), 'chrome-headless-shell', env);
  if (!s.ok) throw new Error(`The render browser is not installed (${s.reason}). Run: node "${path.join(REPO_ROOT, 'bin', 'monster.mjs')}" install`);
  return s.binPath;
}

export async function startBrowser({ env = process.env, gl = env.MONSTER_GL || 'swangle' } = {}) {
  const executable = browserExecutable(env);
  // Text rasterised the same way in every tab and every run, so frames are identical however they are rendered.
  const chromiumOptions = { gl, flags: { 'disable-font-subpixel-positioning': true, 'disable-lcd-text': true, 'disable-gpu-rasterization': true, 'num-raster-threads': '1' } };
  const browser = await openBrowser('chrome', { browserExecutable: executable, chromiumOptions, logLevel: 'error', timeoutInMilliseconds: RENDER_TIMEOUT });
  return { browser, executable, chromiumOptions };
}

export async function composition({ serveUrl, inputProps, browser, executable, chromiumOptions, id = 'MonsterVideo' }) {
  return selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, browserExecutable: executable, chromiumOptions, logLevel: 'error' });
}
