---
name: video
description: Make a video from a sentence, a script or a topic with monster-skill, in one of its styles, with voice and captions. Use when the user asks for a video, an animation, a reel, a short or an explainer clip. While monster-skill is still being built, it can only check its own setup.
---

# monster-skill: video

monster-skill turns a request into a video spec, renders a draft, then the final video.

## Status

This build covers setup only. Rendering, voices and styles arrive in the next milestones. If the user asks for a video now, say that monster-skill can't render yet and offer to check the setup.

## Commands

The repo root is two folders above this file (this file sits in `skills/video/`). Resolve the link to find it.

- Check the setup: `node <repo>/bin/monster.mjs doctor`. Each failed check prints its own fix. Show the user the fix; ask before running any command that needs `sudo`.
- Remove everything monster-skill added: `node <repo>/bin/monster.mjs uninstall` (it lists what it will remove and asks first).
