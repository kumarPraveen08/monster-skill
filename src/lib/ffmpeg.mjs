// Remotion ships FFmpeg inside a platform npm package, so it is covered by
// package-lock.json's integrity hashes and needs no separate download.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './paths.mjs';

function isMusl() {
  if (process.platform !== 'linux') return false;
  const report = process.report?.getReport?.();
  return report && typeof report === 'object' ? !report.header?.glibcVersionRuntime : false;
}

export function compositorPackage(platform = process.platform, arch = process.arch) {
  if (platform === 'win32' && arch === 'x64') return '@remotion/compositor-win32-x64-msvc';
  if (platform === 'darwin' && (arch === 'x64' || arch === 'arm64')) return `@remotion/compositor-darwin-${arch}`;
  if (platform === 'linux' && (arch === 'x64' || arch === 'arm64')) return `@remotion/compositor-linux-${arch}-${isMusl() ? 'musl' : 'gnu'}`;
  return null;
}

export function ffmpegInfo() {
  const pkg = compositorPackage();
  if (!pkg) return { ok: false, reason: `Remotion has no FFmpeg build for ${process.platform}-${process.arch}` };
  let dir;
  try {
    const require = createRequire(path.join(REPO_ROOT, 'package.json'));
    dir = path.dirname(require.resolve(`${pkg}/package.json`));
  } catch {
    return { ok: false, reason: `${pkg} is not installed` };
  }
  const bin = path.join(dir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
  if (!fs.existsSync(bin)) return { ok: false, reason: `FFmpeg is missing from ${pkg}` };
  const env = { ...process.env };
  if (process.platform === 'darwin') env.DYLD_LIBRARY_PATH = dir;
  if (process.platform === 'linux') env.LD_LIBRARY_PATH = [dir, env.LD_LIBRARY_PATH].filter(Boolean).join(path.delimiter);
  const res = spawnSync(bin, ['-hide_banner', '-version'], { cwd: dir, env, encoding: 'utf8' });
  if (res.status !== 0) return { ok: false, bin, reason: `FFmpeg would not start: ${(res.stderr || String(res.error)).trim().split('\n')[0]}` };
  const version = res.stdout.split('\n')[0].replace(/^ffmpeg version\s*/, '').split(' ')[0];
  return { ok: true, bin, dir, version };
}
