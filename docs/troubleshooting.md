# Troubleshooting

Start with `monster doctor`. It checks Node, uv, Python, FFmpeg, fonts, the browser and its system libraries, and the skill link, and prints the fix for each problem.

**The browser won't start on Linux.** It needs a few system libraries. `doctor` lists the missing ones and the install command for your system (it may need `sudo`).

**"The spec has N problems".** Each one names the scene, the layer and the field, and says what to change. Run `monster validate <spec>` after each fix.

**A voice isn't installed.** Run `monster voices install kokoro`. Without a voice, `--silent` renders the video with no narration.

**No place called "…" is in the map data.** Check the spelling, add `"country"`, or give the stop's `lat` and `lon`.

**Rendering is slow.** Use `monster preview` while you work: it's a third of the size at 15 fps. Only scenes that changed render again. 3D styles take longer than 2D. `--workers=N` sets how many scenes render at once.

**3D looks slightly different between runs.** 3D renders on the CPU in software, which can move a few edge pixels from one run to the next. 2D renders are exactly the same every time.

**A render timed out on a slow machine.** Set `MONSTER_RENDER_TIMEOUT` to more milliseconds (the default is 120000).

**The skill doesn't show up in Claude Code.** Run `monster doctor`; if the link is missing or points elsewhere, run the installer again. If you keep another `video` skill, set `CLAUDE_SKILLS_DIR` or reinstall with `--force` (it keeps a backup).

**Start over.** `monster uninstall` removes everything monster-skill added; then run the installer again.
