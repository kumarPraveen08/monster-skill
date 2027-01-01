# Quick start

For the whole flow from idea and script to YouTube, read the [step-by-step guide](guide.md).

## With Claude Code

Ask for a video in plain words, for example:

> Make a 30 second reel explaining why we yawn, in a flat space style, with narration and captions.

Claude writes the video spec, checks it, shows you a strip of key frames from a quick draft, and renders the final file. To change one part, say so ("make scene 3 slower", "use my logo"); only that part renders again.

## From the command line

`monster` below means `node bin/monster.mjs` in the repo folder.

```sh
monster new "Drink a glass of water when you wake up, because your body has gone hours without any."
monster preview videos/drink-a-glass-of-water-when-you.json
monster render videos/drink-a-glass-of-water-when-you.json --format=mp4,webm
```

`monster new` writes a starter spec: one narrated, captioned scene per short phrase, in the style that best matches the words. Add `--style=<id>`, `--aspect=16:9` (or `1:1`, `4:5`) or `--language=hi`. Then edit the spec: the format is in [spec/README.md](../spec/README.md), and [examples](../examples/README.md) shows five finished videos with their specs.

`preview` makes a small, fast draft and a strip of key frames (a PNG). `render` makes the final 1080p video plus a cover image, and `.srt` and `.vtt` caption files when the video is narrated.

Sizes: 9:16 for reels and shorts, 16:9 for YouTube, 1:1 or 4:5 for feeds, or any custom size. v1 is tested up to 60 seconds.
