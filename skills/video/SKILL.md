---
name: video
description: Make a video with monster-skill from a sentence, a script or a topic, written as a video spec and rendered to MP4, WebM or GIF, with narration, captions and music. Use when the user asks for a video, an animation, a reel, a short or an explainer clip, in one of 15 looks or the user's own style and brand.
---

# monster-skill: video

monster-skill renders a video from a JSON spec. You write the spec, check it, look at a draft, then render the final video.

The repo root is two folders above this file (this file sits in `skills/video/`); resolve the link to find it. Below, `monster` means `node <repo>/bin/monster.mjs`.

## Status

Works now: text, shapes, charts, images, video clips, simple 3D shapes, animations, transitions, every aspect ratio, MP4/WebM/GIF, cover images, narration in English and Hindi with word-by-word captions and .srt/.vtt files, music that dips under the voice, 15 named styles, map routes between real cities, a brand kit and saved custom styles.

Voices are local. Kokoro speaks English and Hindi (about 860 MB with its packages). Pocket TTS (`monster voices install pocket`, `--language=fr|de|pt|it|es|nl` for more) speaks English and six European languages; use it only if the user asks for it, with `"audio": { "narrator": { "provider": "pocket", "voice": "alba" } }`, and tell them its model is CC BY 4.0 (credit Kyutai) and the voices `cosette` and `jean` are non-commercial. The first time a video needs a voice that `monster voices providers` doesn't show as installed, tell the user the size and ask before you run `monster voices install <name> --yes`. Never send a script to a cloud voice service unless the user asks for one: then show them the notice from `monster voices cloud openai`, and only after their yes run it (it asks) and use `"audio": { "narrator": { "provider": "openai", "voice": "coral" } }`. They put their own key in `MONSTER_OPENAI_API_KEY`; never ask them to paste the key to you.

## Styles and brand

- `monster styles <words>` finds looks by mood or topic (for example `monster styles space explainer`) and prints each style's family; set `"defaults": { "style": "<id>" }`, or `"style"` on one scene.
- Before writing scenes, read `families/<family>.md` (next to this file) for each family the video uses, and no others. Only fetch a style's full file (`monster styles show <id>`) when you need its details.
- For a trip between places use a `map` layer: stops can be city names (`{ "name": "Agra" }`, add `"country"` when two cities share a name) or `lat`/`lon`; `"view": "3d"` draws a globe. The map's data credit stays on screen.
- A brand kit goes in `"brand"`: a logo file, colours and an optional font file. It sits on top of any style.
- Custom style from a description or reference images: pick the closest built-in style, then write a style file that `extends` it with new tokens (and options). For images, run `monster styles colors <image>` for the main colours and look at the image yourself for mood and shapes. Name it after the look, never after a real brand, studio, game or creator; don't copy logos, characters or screens. Save it with `monster styles add <file>`, then `monster styles preview <id>` and check the key frames before using it.

## YouTube

When the video is for YouTube, or the user asks about a thumbnail, title, chapters, description, Shorts, a recording to tighten, retention or their channel, read `youtube.md` (next to this file) and follow it. Don't read it otherwise.

## Steps

1. Read `<repo>/spec/README.md` for the format. For a quick start, `monster new "<the user's sentence or script>" [--style=<id>] [--aspect=16:9] [--language=hi]` writes a narrated, captioned starter spec in the best-matching style; or copy the closest file in `<repo>/spec/examples/`.
2. Write the spec next to where the user wants the video (default: `./videos/<name>.json`). Turn a topic into a short script first (about 2 to 3 words a second, up to 60 seconds), then give each scene real visuals: charts for numbers, a map for places, characters for steps. Choose the aspect from the platform: 9:16 for reels and shorts, 16:9 for YouTube, 1:1 or 4:5 for feeds. Keep text short and large.
3. `monster validate <spec>`. Fix every problem it names, then validate again.
   For narration, give each scene `"narration"` and `"duration": "fit-to-narration"`; turn on `audio.captions` for captions. Ask for the user's own music file rather than downloading one.
4. `monster preview <spec>`. It prints a strip of key frames (a PNG). Look at the strip, fix anything that reads badly (overlaps, text off screen, empty frames), and preview again.
5. `monster render <spec>` for the final file; add `--format=mp4,webm,gif` if asked. Add `--engine=fast` to draw 2D scenes without a browser (faster; 3D scenes, video clips and web pictures still use the browser). Tell the user where the files are.

To change one scene ("make scene 3 slower"), edit only that scene in the spec and render again; unchanged scenes come from the cache.

## Setup problems

`monster doctor` checks the setup and prints the fix for each problem. Show the user the fix; ask before running anything that needs `sudo`. `monster uninstall` lists what monster-skill added and asks before removing it.
