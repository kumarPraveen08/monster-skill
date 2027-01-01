# monster-skill

Make finished videos by asking for them. monster-skill is a [Claude Code](https://claude.com/claude-code) skill and a command line tool: you describe a video, and it writes the script, turns it into scenes, adds a voice and captions, and renders an MP4, with the thumbnail, title, chapters and description YouTube asks for.

It runs on your own computer, the voices are local, and nothing is ever uploaded or posted for you.

> Status: v1.0.0, tested on macOS, Linux and Windows.

## What you can make

- Explainers, reels, Shorts, quote videos, stat videos, map journeys and 3D stories, up to 60 seconds at 1080p.
- In 15 original looks, or your own brand's logo, colours and font.
- Narrated in English or Hindi (or French, German, Portuguese, Italian, Spanish and Dutch with Pocket TTS), with word-by-word captions and `.srt` and `.vtt` files.
- In 9:16, 16:9, 1:1, 4:5 or any size, as MP4, WebM or GIF.
- With a YouTube-ready thumbnail, a checked title, chapters and a description, plus Shorts cut from the same video.

## Install

You need [Node.js](https://nodejs.org) 20.11 or newer and git.

```sh
git clone https://github.com/kumarPraveen08/monster-skill
cd monster-skill
./install.sh                      # macOS and Linux
node bin/monster.mjs doctor       # checks everything and prints a fix for anything missing
node bin/monster.mjs voices install kokoro   # the English and Hindi voice (about 860 MB, asks first)
```

On Windows, in PowerShell: `powershell -ExecutionPolicy Bypass -File .\install.ps1`.

The installer downloads only pinned versions, checks each one against a SHA-256, keeps everything in `~/.monster-skill` and links the `video` skill into Claude Code. It changes nothing else. More in [docs/install.md](docs/install.md).

## Your first video

**With Claude Code**, ask in plain words:

> Make a 45 second YouTube video about three small habits that save money, in the paper collage look, with narration, captions and a thumbnail.

**By hand** (`monster` means `node bin/monster.mjs`):

```sh
monster new "Saving money is easier with a plan. First, write down what you spend for a week." --aspect=16:9
monster preview videos/saving-money-is-easier-with-a-plan.json
monster render videos/saving-money-is-easier-with-a-plan.json
```

## How a video gets made

Making a video is one flow, and the YouTube steps are part of it. The [step-by-step guide](docs/guide.md) walks through each one, for beginners too.

1. **Idea:** what the video is for, who watches it and its shape.
2. **Script:** a hook scored against 21 hook formulas, then one short idea per scene, in your own voice if you set up a voice file.
3. **Look:** one of 15 styles, or your brand.
4. **Plan:** the script becomes a video plan (a JSON "spec") with scenes, narration and captions, checked for problems.
5. **Preview:** a fast draft and a strip of key frames to look over.
6. **Render:** the final 1080p video, cover image and caption files.
7. **YouTube package:** thumbnail, title check, chapters and a description file.
8. **Shorts:** vertical clips from the best scenes.
9. **After it's live:** which scene lost viewers, what works in your niche, and what to make next.

## The `/video` skill

Installing links one skill, `video`, into Claude Code. Ask for any video and Claude uses it. The skill:

- writes the script and the plan, checks it, previews it, looks at the key frames and fixes what reads badly before showing you;
- picks a look that suits the topic, or uses your brand;
- asks before any download (like the voice) and before any cloud service sees your script;
- for YouTube videos, also writes and scores the hook, writes in your voice from `~/.claude/youtube/voice.md`, makes the thumbnail, title, chapters and description, cuts Shorts, tightens recordings and reads your retention data.

The YouTube steps are built into this one skill: there is nothing extra to install.

## Commands

| Command | What it does |
| --- | --- |
| `monster doctor` | Checks the setup and prints the fix for each problem |
| `monster new "script"` | A starter video plan from a sentence, script or topic (`--aspect`, `--style`, `--language=hi`) |
| `monster validate plan.json` | Checks a plan and names each problem by scene and field |
| `monster preview plan.json` | A fast, small draft and a strip of key frames |
| `monster render plan.json` | The final video (`--format=mp4,webm,gif`, `--engine=fast`, `--scenes=a,b --aspect=9:16` for a Short) |
| `monster still plan.json --frame=0,45` | Single frames as pictures |
| `monster hook "line" "line"` | Scores opening lines against 21 hook formulas |
| `monster package plan.json` | Thumbnail, title check, chapters and description file beside the video |
| `monster cut rec.mp4 --transcript=rec.srt` | Cuts pauses, filler and retakes from a recording into a new file |
| `monster retention plan.json retention.csv` | Names the scene where viewers left |
| `monster outliers collected.json` | Ranks videos by how far each beat its own channel |
| `monster voice-file` | Sets up your voice file for scripts |
| `monster styles [words]` | Lists and searches looks; `show`, `add`, `preview`, `colors`, `remove` |
| `monster voices list \| providers \| install kokoro \| install pocket \| cloud openai` | The voice library, the local voices and the optional cloud voice |
| `monster uninstall` | Lists what monster-skill added, asks, then removes it |

## Voices

The default voice, Kokoro, runs on your computer and speaks English and Hindi. Pocket TTS, another local voice, speaks English and six European languages on any CPU (`monster voices install pocket`). Indic Parler speaks Hindi and 20 more Indian languages. If you prefer OpenAI's voice, you can use it with your own key after a notice that says what is sent where. See [docs/voices.md](docs/voices.md).

## Two ways to draw frames

- **Browser engine (default):** draws every look, 2D and 3D.
- **Fast engine (`--engine=fast`):** draws 2D scenes without a browser, up to about 2.5 times faster. 3D scenes, video clips and pictures from the web still use the browser, scene by scene. See [docs/fast-engine.md](docs/fast-engine.md).

Scenes are cached, so after an edit only the changed scenes are drawn again, and scenes are drawn side by side on all your CPU cores.

## Docs

[Step-by-step guide](docs/guide.md) · [install](docs/install.md) · [quick start](docs/quick-start.md) · [styles](docs/styles.md) · [voices](docs/voices.md) · [YouTube steps](docs/youtube.md) · [fast engine](docs/fast-engine.md) · [video plan format](spec/README.md) · [troubleshooting](docs/troubleshooting.md) · [benchmarks](docs/benchmarks.md) · [examples](examples/README.md)

## Layout

| Path | What it is |
| --- | --- |
| `bin/monster.mjs` | The `monster` command line tool |
| `skills/video/` | The Claude Code skill and its guides |
| `engine/` | The scenes, layers, animations and transitions (Remotion and the fast engine) |
| `spec/` | The video plan format, its docs and sample plans |
| `styles/` | The 15 built-in looks |
| `src/` | Installer, rendering, voices, YouTube steps and shared helpers |
| `audio/` | Python project for voices and word timings (locked with uv) |
| `youtube/` | Hook formulas and YouTube tools from youtube-agent-skill (MIT, Jake Schincariol) |
| `examples/` | Five example videos with their plans |
| `tests/` | Node tests (`npm test`); Python tests live in `audio/tests` |

## Development

```sh
npm ci
npm run lint
npm test
npm run test:render       # real renders; needs the install first
cd audio && uv run --frozen ruff check . && uv run --frozen pytest
```

CI runs lint, tests, a real install and `doctor` on macOS, Linux and Windows for every push.

## Licensing

monster-skill is under the [MIT License](LICENSE). Remotion is free for individuals and companies of up to 3 people; larger companies need a [Remotion company license](https://www.remotion.dev/license). The fast engine uses [Takumi](https://github.com/kane50613/takumi) (MIT or Apache-2.0). The optional Pocket TTS voice is Kyutai's (code MIT, model CC BY 4.0). The YouTube tools in `youtube/` are from [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) by Jake Schincariol, under the MIT License in `youtube/LICENSE`. Third-party notices are in [NOTICE](NOTICE).
