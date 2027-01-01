# YouTube

These steps are part of making any video; the [step-by-step guide](guide.md) shows where each one fits.

Ask `/video` for a YouTube video and it does the YouTube steps as part of the same flow. There are no separate YouTube commands to learn; the skill runs these for you. Nothing is ever uploaded: you get files and text, and you publish by hand.

The scoring and checking tools and the 21 hook formulas come from [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) by Jake Schincariol (MIT). They live in `youtube/` and run in monster's own Python.

| Step | What it does | Command the skill runs |
| --- | --- | --- |
| Voice | Writes narration in your voice from `~/.claude/youtube/voice.md` | `monster voice-file` sets it up |
| Hook | Writes five openings from different formulas and scores them | `monster hook "line 1" "line 2"` |
| Package | 1280x720 JPEG thumbnail under 2 MB in the video's style, a title and thumbnail-text check, chapters from the scenes, and a `.description.txt` with description, chapters and credits | `monster package spec.json` |
| Shorts | A 9:16 cut of one to three scenes, under 60 seconds | `monster render spec.json --scenes=a,b --aspect=9:16` |
| Tighten a recording | Cuts dead air, filler and retakes into a new file and moves the captions to match | `monster cut rec.mp4 --transcript=rec.srt` |
| Retention | Names the scene where viewers left, from a YouTube Studio export | `monster retention spec.json retention.csv` |
| Research | Ranks collected videos by how far each beat its own channel | `monster outliers collected.json` |

## The spec's youtube block

```json
"youtube": {
  "title": "Save 10 percent with 3 small habits",
  "thumbnailText": "SAVE MORE",
  "thumbnailScene": "s2",
  "description": "What the video covers, in a few lines.",
  "tags": ["money", "saving"]
}
```

Give a scene `"chapter": "Its title"` when its first text isn't a good chapter name. YouTube shows chapters only when there are at least three and each is 10 seconds or more; `package` tells you when a video is too short for them.

Scores are a reason to look again, not a promise of views.
