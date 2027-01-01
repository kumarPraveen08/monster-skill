# Making videos for YouTube

Read this only when the video is for YouTube (a channel video, a Short, a thumbnail, a description, a recording to tighten, or a channel question). It folds the YouTube steps into this skill: never tell the user to run a separate yt skill or command. The scoring tools come from youtube-agent-skill by Jake Schincariol (MIT), in `<repo>/youtube/`.

Nothing here publishes. Every step ends with files and text the user uploads themselves.

## Voice

Before writing narration or captions, read the user's voice file: `~/.claude/youtube/voice.md`. If it doesn't exist, offer `monster voice-file` to set it up, or to write it from three of their own videos. Write in their words and rhythm. The file stays on their computer.

## The hook (the first 15 seconds)

1. Read `<repo>/youtube/hooks.json` (21 formulas, each with a shape, an example and its failure mode).
2. Write five hooks from different formulas. Each confirms the title's promise in its first sentence, raises one question and shows the payoff exists.
3. `monster hook "hook 1" "hook 2" ...` scores them. Use the best as scene 1's narration. A score is a reason to look again, not a promise; if the top two are close, let the user pick.

Then write the rest: one scene per beat, about 2 to 3 spoken words a second, a re-hook every 30 to 45 seconds. `monster new "<the script>"` gives a starting spec.

## Title, thumbnail, chapters and description

Put this in the spec and run `monster package <spec>`:

```json
"youtube": { "title": "…", "thumbnailText": "2–4 BIG WORDS", "thumbnailScene": "<scene id>", "description": "…", "tags": ["…"] }
```

- Title and thumbnail text are one pairing: different words, the title under 60 characters (40 for mobile). `package` checks it and lists fixes.
- Give scenes a `"chapter"` title where the first text isn't a good one. Chapters appear only when every chapter is 10 seconds or more and there are at least three; `package` says when the video is too short.
- Tags barely matter; a few accurate ones are enough.
- For a recording rather than a monster video, pass `--transcript=recording.srt` and chapters come from its pauses; retitle them.

## Shorts

- From a monster video: pick 1 to 3 scenes that make sense alone, then `monster render <spec> --scenes=<ids> --aspect=9:16`. Rewrite the first line as its own hook first. Keep it under 60 seconds.
- From the user's footage: a 9:16 spec whose scene has a `video` layer with `"trimStart"` at the moment and `"muted": false`, the scene's duration the length of the moment, a title card with the new first line, and captions.

## Tightening a recording

`monster cut recording.mp4 --transcript=recording.srt` removes dead air, filler and retakes into a new file and moves the captions to match; `--dry-run` lists the cuts first. Show the user the list before cutting anything long.

## After it's live

- Retention: ask for the Studio export (Analytics, the video, Engagement, the retention chart's download button), then `monster retention <spec> retention.csv`. Fix the scene it names: a big opening loss means rewrite scene 1's hook; a cliff means that scene; a steady slide means tighten the middle. Change only that scene and render again.
- Planning: size a week to the hours the user actually has (one main video, one quick one, a few Shorts), each item ready for `monster new`.
- Niche research: collect public listings only (never log in), as `[{"channel","title","views","url"}]` with 4 or more videos per channel, then `monster outliers collected.json`. Name the formula each winner used, and the idea it suggests.
- Channel audit: look at titles, thumbnails, upload rhythm and the first 15 seconds, and end with the single most important fix.
- Comments: sort into questions to answer, praise, criticism worth a reply and ones to skip; draft replies in the user's voice for them to post, and say which one to pin.

Never invent a number. If a figure is missing, ask for it or leave it out.
