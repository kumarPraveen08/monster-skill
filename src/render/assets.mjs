// Copies a spec's local files into the bundle's public folder under
// content-hashed names, and points the spec at them.
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Returns { spec, assetHashes, audio } with local paths rewritten to staged copies. */
export async function stageAssets(spec, { baseDir, serveUrl, audio = null }) {
  const out = structuredClone(spec);
  const assetHashes = {};
  const publicDir = path.join(serveUrl, 'public', 'assets');
  const stage = async (src, absolute = false) => {
    if (!src || /^https:\/\//.test(src)) return src;
    const abs = absolute ? src : path.resolve(baseDir, src);
    const sha = hashFile(abs);
    const name = `${sha.slice(0, 24)}${path.extname(abs).toLowerCase()}`;
    const dest = path.join(publicDir, name);
    if (!fs.existsSync(dest)) {
      await fsp.mkdir(publicDir, { recursive: true });
      await fsp.copyFile(abs, `${dest}.tmp-${process.pid}`);
      await fsp.rename(`${dest}.tmp-${process.pid}`, dest);
    }
    assetHashes[src] = sha;
    return `assets/${name}`;
  };
  for (const scene of out.scenes) {
    for (const layer of scene.layers ?? []) {
      if (layer.src) layer.src = await stage(layer.src);
    }
  }
  if (out.brand?.logo) out.brand.logo = await stage(out.brand.logo);
  if (out.brand?.font?.src) out.brand.font.src = await stage(out.brand.font.src);
  let stagedAudio = null;
  if (audio) {
    stagedAudio = { ...audio, voice: [], music: [], sfx: [] };
    for (const kind of ['voice', 'music', 'sfx']) {
      for (const t of audio[kind]) {
        const staged = t.file ? await stage(t.file, true) : await stage(t.src);
        stagedAudio[kind].push({ ...t, file: undefined, src: staged, sha: assetHashes[t.file ?? t.src] });
      }
    }
  }
  return { spec: out, assetHashes, audio: stagedAudio };
}
