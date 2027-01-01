# The step-by-step guide

This guide takes you from an idea to a finished video, with everything YouTube asks for beside it. Follow it in order the first time. Every step shows two ways to do it:

- **With Claude Code:** ask in plain words. The `/video` skill runs the commands for you.
- **By hand:** run the command yourself. `monster` means `node bin/monster.mjs`, run in the monster-skill folder.

You don't need to know video editing or code. Nothing is ever uploaded or posted for you: every step ends with files on your computer.

## Step 0. Install once and check

You need [Node.js](https://nodejs.org) 20.11 or newer and git.

```sh
git clone https://github.com/kumarPraveen08/monster-skill
cd monster-skill
./install.sh                  # macOS and Linux
# Windows (PowerShell): powershell -ExecutionPolicy Bypass -File .\install.ps1
monster doctor
```

`doctor` checks every part and prints the exact fix for anything missing. The installer links the `video` skill into Claude Code, so `/video` works in any Claude Code session.

The voice is a separate download because it is big (about 860 MB). Get it once:

```sh
monster voices install kokoro    # English and Hindi; shows the size and asks first
```

## Step 1. Start with an idea

Write one sentence about what the video is for and who watches it. For example: "Three small habits that save money, for people starting their first job."

- **With Claude Code:** "I want a 45 second YouTube video about three small habits that save money, for people starting their first job."

Pick the shape now, because it changes how everything is laid out:

| Where it goes | Shape |
| --- | --- |
| YouTube video | 16:9 |
| YouTube Shorts, Reels, TikTok | 9:16 |
| Feed posts | 1:1 or 4:5 |

Videos are made at 1080p and 30 frames a second, up to 60 seconds long.

## Step 2. Write the script

Everyone needs a script before the video. The script is what the voice says, scene by scene.

**Your voice (optional but worth it).** If you make videos often, set up a voice file once. It describes how you talk: your words, your rhythm, what you never say. Claude reads it before writing any narration.

```sh
monster voice-file              # makes ~/.claude/youtube/voice.md from a template
```

Fill it in yourself, or ask Claude: "Write my voice file from these three videos of mine."

**The hook (the first line).** The first 15 seconds decide whether people stay. Claude writes five opening lines from different hook formulas and scores them:

```sh
monster hook "I saved 4,000 rupees last month without earning more." "You are paying for things you never use."
```

The best score becomes scene 1. A score is a reason to look again, not a promise of views.

**The rest of the script.** One short idea per scene. People speak about 2 to 3 words a second, so a 45 second video is about 100 to 130 words. For longer videos, give people a reason to keep watching every 30 to 45 seconds.

- **With Claude Code:** "Write the script. Score five hooks first and use the best one."

## Step 3. Choose a look

There are 15 built-in looks. Each is an original design.

```sh
monster styles money tips          # best matches for some words
monster styles preview flat-space-explainer   # a short draft in that look
```

| Look | Good for |
| --- | --- |
| minimal-line-motion | Steps and timelines, calm and clean |
| big-number-graph | Stats and growth, a big number counting up |
| flat-space-explainer | Science explainers |
| paper-collage-explainer | Handmade-feel explainers |
| line-art-growth | Thoughtful topics, a tree that grows |
| stick-figure-explainer | How-tos with a simple character |
| quiet-horizon-film | Quotes and reflective pieces |
| map-route | Trips between real cities on a map or globe |
| retro-console-3d, low-poly-retro-3d, blocky-avatar-world, voxel-build, cartoon-3d-what-if, life-sim, exploded-breakdown | 3D looks for games, journeys, builds, what-ifs and products |

Your own brand: add your logo, colours and font to the video, or make a look from a photo. See [styles](styles.md).

- **With Claude Code:** "Use the paper collage look and my logo at logo.png."

## Step 4. Turn the script into a video plan

A video plan (the "spec") is a small text file that lists the scenes: what each one says, what's on screen and how long it lasts. You rarely write it from nothing:

```sh
monster new "Your whole script here." --aspect=16:9 --style=paper-collage-explainer
# Hindi: add --language=hi
```

That writes a starter plan with one narrated, captioned scene per phrase. Open it to change words, colours or timing; the format is explained in [spec/README.md](../spec/README.md), and [examples](../examples/README.md) has five finished videos with their plans.

Then check it:

```sh
monster validate videos/your-video.json
```

Every problem is named by scene and field, with what to change.

- **With Claude Code:** Claude writes and checks the plan for you.

## Step 5. Voice and captions

Each scene's `narration` is spoken by the voice you installed, and captions are timed to each word. You get `.srt` and `.vtt` caption files with every render. Music can play under the voice and dip while it speaks.

**Which voice.** Kokoro (the default) speaks English and Hindi. For English or a European language, you can also use Pocket TTS, a small voice that runs on any CPU:

```sh
monster voices install pocket                 # English
monster voices install pocket --language=fr   # or de, pt, it, es, nl
```

Then in the plan: `"audio": { "narrator": { "provider": "pocket", "voice": "alba" } }`. Its model is CC BY 4.0, so credit Kyutai where you publish; two of its voices are for non-commercial use only. See [voices](voices.md) for every voice and its license.

**Cloud voice (optional).** If you'd rather use OpenAI's voice, you can, with your own key. No key ships with monster-skill.

1. Put your key in the `MONSTER_OPENAI_API_KEY` setting ([get a key](https://platform.openai.com/api-keys)).
2. Run `monster voices cloud openai`. It says what is sent where and asks for your yes.
3. In the plan: `"audio": { "narrator": { "provider": "openai", "voice": "coral" } }`.

The script's text goes to OpenAI and their charges apply to your account. Turn it off with `monster voices cloud openai --off`. More in [voices](voices.md).

## Step 6. Preview

```sh
monster preview videos/your-video.json
```

You get a small, fast draft and a strip of key frames (one picture). Look at the strip: text off the edge, overlaps or empty frames show up here. Fix the plan and preview again; only the scenes you changed are drawn again.

- **With Claude Code:** Claude looks at the strip itself and fixes what reads badly before showing you.

## Step 7. Make the final video

```sh
monster render videos/your-video.json
monster render videos/your-video.json --format=mp4,webm,gif     # more formats
monster render videos/your-video.json --engine=fast             # faster, see below
```

You get the 1080p MP4, a cover image and the caption files.

**The fast engine.** `--engine=fast` draws 2D scenes without a browser, which is up to about 2.5 times faster. 3D scenes, video clips and pictures from the web still use the browser automatically. See [the fast engine](fast-engine.md).

## Step 8. Get it ready for YouTube

Add a `youtube` part to the plan:

```json
"youtube": {
  "title": "Save 10 percent with 3 small habits",
  "thumbnailText": "SAVE MORE",
  "description": "Three habits that took me from broke at month end to saving every month.",
  "tags": ["money", "saving"]
}
```

Then:

```sh
monster package videos/your-video.json
```

It writes, next to the video:

- **Thumbnail:** a 1280x720 JPEG under 2 MB, in the video's look, with your thumbnail words big.
- **Title check:** a score and what to fix. The title and the thumbnail words should say different things, and the title should stay under 60 characters.
- **Chapters:** from your scenes, when the video is long enough (YouTube needs at least 3 chapters of 10 seconds or more).
- **Description file:** your description, the chapters and any credits, ready to paste.

Upload the video, thumbnail and description yourself in YouTube Studio.

- **With Claude Code:** "Make the YouTube package: title, thumbnail words and description."

## Step 9. Make Shorts from it

Pick one to three scenes that make sense alone, and render them as a vertical Short:

```sh
monster render videos/your-video.json --scenes=hook,tip-2 --aspect=9:16
```

Keep a Short under 60 seconds, and give it its own first line. From your own footage instead: make a 9:16 plan with a `video` scene that starts at the moment you want (`"trimStart"`).

- **With Claude Code:** "Make two Shorts from this video."

## Step 10. Tighten a recording you made (optional)

If you filmed yourself talking, monster can cut the pauses, "um"s and retakes out:

```sh
monster cut recording.mp4 --transcript=recording.srt --dry-run    # list the cuts first
monster cut recording.mp4 --transcript=recording.srt              # write recording-cut.mp4
```

Your original file is never changed, and the captions are moved to match the new timing.

## Step 11. After it's live

- **Where people left:** download the retention data from YouTube Studio (Analytics, your video, Engagement, the retention chart's download button), then:

  ```sh
  monster retention videos/your-video.json retention.csv
  ```

  It names the scene where people left. A big drop at the start means a new hook; a sudden drop means fix that scene; a slow slide means tighten the middle.
- **Ideas that work in your niche:** collect public videos (channel, title, views, link) into a file and run `monster outliers collected.json`. It ranks the videos that beat their own channel's usual views, so you can see which ideas and hooks work.
- **Planning, channel checks and comments:** ask Claude to plan your week around the time you have, review your channel, or sort your comments and draft replies for you to post.

## Cheat sheet

| I want to | With Claude Code, say | By hand |
| --- | --- | --- |
| Check my setup | "Check monster is set up" | `monster doctor` |
| Write and score hooks | "Score five hooks for this" | `monster hook "line" "line"` |
| Start a video | "Make a 30s reel about..." | `monster new "script"` |
| Find a look | "Which look suits this?" | `monster styles words` |
| See a draft | "Show me a draft" | `monster preview plan.json` |
| Make the final video | "Render it" | `monster render plan.json` |
| Make it faster | "Use the fast engine" | `--engine=fast` |
| Thumbnail, title, description | "Make the YouTube package" | `monster package plan.json` |
| Make a Short | "Make a Short from scenes 1 and 2" | `--scenes=a,b --aspect=9:16` |
| Cut pauses from my recording | "Tighten my recording" | `monster cut rec.mp4 --transcript=rec.srt` |
| See where viewers left | "Here's my retention CSV" | `monster retention plan.json file.csv` |

If something goes wrong, run `monster doctor` and see [troubleshooting](troubleshooting.md).
