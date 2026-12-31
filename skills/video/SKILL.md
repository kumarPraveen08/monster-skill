---
name: video
description: Make a video with monster-skill from a sentence, a script or a topic, written as a video spec and rendered to MP4, WebM or GIF, with narration, captions and music. Use when the user asks for a video, an animation, a reel, a short or an explainer clip. Named styles are still being built.
---

# monster-skill: video

monster-skill renders a video from a JSON spec. You write the spec, check it, look at a draft, then render the final video.

The repo root is two folders above this file (this file sits in `skills/video/`); resolve the link to find it. Below, `monster` means `node <repo>/bin/monster.mjs`.

## Status

Works now: text, shapes, charts, images, video clips, simple 3D shapes, animations, transitions, every aspect ratio, MP4/WebM/GIF, cover images, narration in English and Hindi with word-by-word captions and .srt/.vtt files, and music that dips under the voice. Not yet: the named styles.

Voices are local. Kokoro speaks English and Hindi (about 860 MB with its packages). Indic Parler-TTS is an optional Hindi voice (about 4.3 GB) that needs the user's own Hugging Face account and token. The first time a video needs a voice that `monster voices providers` doesn't show as installed, tell the user the size and ask before you run `monster voices install <name> --yes`. Never send a script to a cloud voice service unless the user set one up with their own key and agreed.

## Steps

1. Read `<repo>/spec/README.md` for the format, and copy the closest file in `<repo>/spec/examples/` as a start.
2. Write the spec next to where the user wants the video (default: `./videos/<name>.json`). Choose the aspect from the platform: 9:16 for reels and shorts, 16:9 for YouTube, 1:1 or 4:5 for feeds. Keep text short and large.
3. `monster validate <spec>`. Fix every problem it names, then validate again.
   For narration, give each scene `"narration"` and `"duration": "fit-to-narration"`; turn on `audio.captions` for captions. Ask for the user's own music file rather than downloading one.
4. `monster preview <spec>`. It prints a strip of key frames (a PNG). Look at the strip, fix anything that reads badly (overlaps, text off screen, empty frames), and preview again.
5. `monster render <spec>` for the final file; add `--format=mp4,webm,gif` if asked. Tell the user where the files are.

To change one scene ("make scene 3 slower"), edit only that scene in the spec and render again; unchanged scenes come from the cache.

## Setup problems

`monster doctor` checks the setup and prints the fix for each problem. Show the user the fix; ask before running anything that needs `sudo`. `monster uninstall` lists what monster-skill added and asks before removing it.
