// Runs the FFmpeg that ships with Remotion.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ffmpegInfo } from '../lib/ffmpeg.mjs';

export function ffmpegCommand(bin = 'ffmpeg') {
  const info = ffmpegInfo();
  if (!info.ok) throw new Error(`FFmpeg is not available: ${info.reason}`);
  const exe = bin === 'ffprobe' ? path.join(info.dir, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe') : info.bin;
  const env = { ...process.env };
  if (process.platform === 'darwin') env.DYLD_LIBRARY_PATH = info.dir;
  if (process.platform === 'linux') env.LD_LIBRARY_PATH = [info.dir, env.LD_LIBRARY_PATH].filter(Boolean).join(path.delimiter);
  return { exe, env, cwd: info.dir };
}

export function runFfmpeg(args, { bin = 'ffmpeg' } = {}) {
  const { exe, env, cwd } = ffmpegCommand(bin);
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ['-hide_banner', '-loglevel', 'error', ...args], { env, cwd });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve({ stdout, stderr }) : reject(new Error(`${bin} failed (exit ${code}): ${stderr.trim().split('\n').slice(-3).join(' ')}`))));
  });
}

/** A media file's length in seconds. */
export async function probeDuration(file) {
  const { stdout } = await runFfmpeg(['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { bin: 'ffprobe' });
  const d = Number(stdout.trim());
  if (!Number.isFinite(d)) throw new Error(`Couldn't read the length of ${file}`);
  return d;
}
