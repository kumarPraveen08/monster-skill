# Install

You need Node.js 20.11 or newer and git. Nothing else: the installer brings its own browser, FFmpeg and Python, each pinned to a version and checked by SHA-256.

## macOS and Linux

```sh
git clone https://github.com/kumarPraveen08/monster-skill
cd monster-skill
./install.sh
```

## Windows

In PowerShell:

```powershell
git clone https://github.com/kumarPraveen08/monster-skill
cd monster-skill
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

## What it does

- Installs the Node packages from `package-lock.json`, including Remotion and the FFmpeg it bundles.
- Downloads uv and Chrome Headless Shell at the versions in `install/manifest.json`.
- Sets up its own Python 3.12 with the locked packages in `audio/uv.lock`.
- Links the `video` skill into `~/.claude/skills` (or `CLAUDE_SKILLS_DIR`). If a `video` skill is already there, it asks first and keeps a backup.

Everything goes in `~/.monster-skill` (set `MONSTER_HOME` to change it). Voices are a separate download, done only when you agree: see [voices](voices.md).

Options: `--force` replaces an existing `video` skill without asking (a backup is still kept), `--skip-python` and `--skip-browser` leave those parts out.

## Check and remove

```sh
node bin/monster.mjs doctor      # every check, with the fix for each one that fails
node bin/monster.mjs uninstall   # lists what it added, asks, then removes it
```

If you move the repo folder, run the installer again from the new place; it relinks the skill.
