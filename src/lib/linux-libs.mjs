// Finds the system libraries Chrome needs on Linux and the exact command to add them.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

// library file -> [Debian/Ubuntu package, Fedora/RHEL package]
const LIBS = {
  'libnss3.so': ['libnss3', 'nss'],
  'libnssutil3.so': ['libnss3', 'nss'],
  'libsmime3.so': ['libnss3', 'nss'],
  'libnspr4.so': ['libnspr4', 'nspr'],
  'libatk-1.0.so.0': ['libatk1.0-0', 'atk'],
  'libatk-bridge-2.0.so.0': ['libatk-bridge2.0-0', 'at-spi2-atk'],
  'libatspi.so.0': ['libatspi2.0-0', 'at-spi2-core'],
  'libcups.so.2': ['libcups2', 'cups-libs'],
  'libdrm.so.2': ['libdrm2', 'libdrm'],
  'libxkbcommon.so.0': ['libxkbcommon0', 'libxkbcommon'],
  'libXcomposite.so.1': ['libxcomposite1', 'libXcomposite'],
  'libXdamage.so.1': ['libxdamage1', 'libXdamage'],
  'libXfixes.so.3': ['libxfixes3', 'libXfixes'],
  'libXrandr.so.2': ['libxrandr2', 'libXrandr'],
  'libXext.so.6': ['libxext6', 'libXext'],
  'libX11.so.6': ['libx11-6', 'libX11'],
  'libxcb.so.1': ['libxcb1', 'libxcb'],
  'libgbm.so.1': ['libgbm1', 'mesa-libgbm'],
  'libpango-1.0.so.0': ['libpango-1.0-0', 'pango'],
  'libcairo.so.2': ['libcairo2', 'cairo'],
  'libasound.so.2': ['libasound2', 'alsa-lib'],
  'libdbus-1.so.3': ['libdbus-1-3', 'dbus-libs'],
  'libexpat.so.1': ['libexpat1', 'expat'],
  'libglib-2.0.so.0': ['libglib2.0-0', 'glib2'],
  'libgobject-2.0.so.0': ['libglib2.0-0', 'glib2'],
  'libgio-2.0.so.0': ['libglib2.0-0', 'glib2'],
};

// Packages renamed with a "t64" suffix on Ubuntu 24.04+ and Debian 13+.
const T64 = new Set(['libasound2', 'libatk1.0-0', 'libatk-bridge2.0-0', 'libcups2', 'libglib2.0-0', 'libatspi2.0-0']);

export function osRelease(file = '/etc/os-release') {
  try {
    const out = {};
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_]+)=(.*)$/);
      if (m) out[m[1]] = m[2].replace(/^"|"$/g, '');
    }
    return out;
  } catch {
    return {};
  }
}

export function missingLibraries(binary) {
  const res = spawnSync('ldd', [binary], { encoding: 'utf8' });
  if (res.status !== 0 && !res.stdout) return { checked: false, missing: [] };
  const missing = res.stdout
    .split('\n')
    .filter((l) => l.includes('=> not found'))
    .map((l) => l.trim().split(/\s+/)[0]);
  return { checked: true, missing: [...new Set(missing)] };
}

export function installCommand(missing, release = osRelease()) {
  const family = `${release.ID ?? ''} ${release.ID_LIKE ?? ''}`;
  const version = parseFloat(release.VERSION_ID ?? '0');
  if (/debian|ubuntu/.test(family)) {
    const t64 = (release.ID === 'ubuntu' && version >= 24.04) || (release.ID === 'debian' && version >= 13);
    const pkgs = new Set(missing.map((lib) => LIBS[lib]?.[0]).filter(Boolean).map((p) => (t64 && T64.has(p) ? `${p}t64` : p)));
    return pkgs.size ? `sudo apt-get update && sudo apt-get install -y ${[...pkgs].sort().join(' ')}` : null;
  }
  if (/fedora|rhel|centos/.test(family)) {
    const pkgs = new Set(missing.map((lib) => LIBS[lib]?.[1]).filter(Boolean));
    return pkgs.size ? `sudo dnf install -y ${[...pkgs].sort().join(' ')}` : null;
  }
  return null;
}
