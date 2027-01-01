# monster-skill

A Claude Code skill that turns a plain request into a finished video in many styles, with voice and captions.

> Status: v1.0.0. Everything in v1 works: install, `doctor`, `uninstall`, `monster new` from a sentence, rendering to MP4, WebM or GIF, local Kokoro voices for English and Hindi, captions, music that dips under the voice, 15 looks, map routes between real cities, a brand kit and your own saved styles.

Docs: [install](docs/install.md), [quick start](docs/quick-start.md), [styles](docs/styles.md), [voices](docs/voices.md), [troubleshooting](docs/troubleshooting.md), [benchmarks](docs/benchmarks.md), [examples](examples/README.md).

## Install

You need [Node.js](https://nodejs.org) 20.11 or newer and git. Everything else is downloaded at pinned versions and checked against a SHA-256 before use.

```sh
git clone https://github.com/kumarPraveen08/monster-skill
cd monster-skill
./install.sh                  # macOS and Linux
```

On Windows, in PowerShell:

```powershell
git clone https://github.com/kumarPraveen08/monster-skill
cd monster-skill
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

The installer:

- installs the Node packages from `package-lock.json` (each one checked by its integrity hash), including Remotion and the FFmpeg build it bundles;
- downloads [uv](https://github.com/astral-sh/uv) and Chrome Headless Shell at the versions and hashes in [`install/manifest.json`](install/manifest.json);
- uses uv to set up its own Python 3.12 and the locked packages in [`audio/uv.lock`](audio/uv.lock), so your system Python doesn't matter;
- links the `video` skill into `~/.claude/skills`. If something named `video` is already there, it asks first and keeps a backup.

All its files go in `~/.monster-skill` (set `MONSTER_HOME` to change it). It changes nothing else.

## Commands

```sh
node bin/monster.mjs validate spec/examples/hello-minimal.json   # check a spec; problems are named by scene and field
node bin/monster.mjs preview spec/examples/hello-minimal.json    # low-res draft plus a strip of key frames, in seconds
node bin/monster.mjs render spec/examples/hello-minimal.json --format=mp4,webm,gif
node bin/monster.mjs still spec/examples/hello-minimal.json --frame=0,45
node bin/monster.mjs doctor       # checks Node, uv, Python, FFmpeg, fonts, the browser and its libraries, and the skill link
node bin/monster.mjs uninstall    # lists what it added, asks, then removes it
```

The spec format is described in [spec/README.md](spec/README.md). Each render also writes a cover image. Scenes are cached by content, so after an edit only the changed scenes render again, and scenes render in parallel across CPU cores.

`--engine=fast` draws 2D scenes without a browser, which is faster for most videos; see [docs/fast-engine.md](docs/fast-engine.md).

For YouTube, `/video` also writes the hook, a thumbnail, a checked title, chapters and a description file, cuts Shorts and tightens recordings. Nothing is ever uploaded. See [docs/youtube.md](docs/youtube.md).

`doctor` prints the exact fix for each failed check. If you move the repo folder, run `install` again from the new place and it relinks the skill.

## Layout

| Path | What it is |
| --- | --- |
| `bin/monster.mjs` | The `monster` command line tool |
| `src/` | Installer, doctor, uninstall and shared helpers |
| `install/manifest.json` | Every download outside npm and uv, pinned with SHA-256 |
| `examples/` | Five example videos and links to their specs |
| `audio/` | Python project for voices and word timings (locked with uv) |
| `engine/` | The Remotion composition: layers, animations, transitions, 3D |
| `spec/` | The video spec schema, its docs and sample specs |
| `src/render/` | Scene cache, parallel rendering and FFmpeg output |
| `skills/video/` | The Claude Code skill |
| `youtube/` | YouTube scoring tools and hook formulas from youtube-agent-skill (MIT, Jake Schincariol) |
| `tests/` | Node tests (`npm test`); Python tests live in `audio/tests` |

## Development

```sh
npm ci
npm run lint
npm test
npm run test:render       # real renders; needs `install` first
cd audio && uv run --frozen ruff check . && uv run --frozen pytest
```

CI runs lint, tests and a real install plus `doctor` on macOS, Linux and Windows for every push.

## Licensing

monster-skill is under the [MIT License](LICENSE). The fast engine uses [Takumi](https://github.com/kane50613/takumi) (MIT or Apache-2.0). Remotion is free for individuals and companies of up to 3 people; larger companies need a [Remotion company license](https://www.remotion.dev/license). The YouTube tools in `youtube/` are from [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) by Jake Schincariol, under the MIT License in `youtube/LICENSE`. Third-party notices are in [NOTICE](NOTICE).
