#!/usr/bin/env node
import { install } from '../src/commands/install.mjs';
import { doctor } from '../src/commands/doctor.mjs';
import { uninstall } from '../src/commands/uninstall.mjs';
import { parseArgs } from '../src/lib/ui.mjs';
import { newSpec, render, still, validate } from '../src/commands/video.mjs';
import { voices } from '../src/commands/voices.mjs';
import { styles } from '../src/commands/styles.mjs';
import { cut, hook, outliers, packageCmd, retention, voiceFile } from '../src/commands/youtube.mjs';

const HELP = `monster: make videos in many styles from one spec

Usage: monster <command> [options]

  install     Download the pinned tools, set up Python, link the Claude Code skill
                --force         replace an existing skill of the same name (a backup is kept)
                --skip-python   skip the Python setup
                --skip-browser  skip the browser download
  doctor      Check the setup and print the fix for each problem
                --json          print the report as JSON
  uninstall   List what monster-skill added, then remove it
                --yes           don't ask before removing

  new         A starter spec from a sentence, script or topic: narrated, captioned, styled
                monster new "Walk ten minutes a day." [--style=id] [--language=hi] [--aspect=16:9] [--out=file.json]
  validate    Check a spec and explain any problems
                monster validate spec.json [--json]
  preview     Fast low-res draft plus a strip of key frames
                monster preview spec.json [--out=file.mp4]
  render      Final video
                monster render spec.json [--out=file.mp4] [--format=mp4,webm,gif] [--workers=N] [--gl=angle] [--silent]
                monster render spec.json --scenes=hook,tip --aspect=9:16   (a Short from some scenes)
                monster render spec.json --engine=fast   (2D scenes drawn without a browser; 3D scenes still use it)
  still       Single frames as PNG
                monster still spec.json --frame=0,45 [--scale=0.5]

  For YouTube (nothing is ever uploaded):
  hook        Score opening lines against 21 hook formulas
                monster hook "first line" ["another"]
  package     Thumbnail, title check, chapters and description file beside the video
                monster package spec.json [--out=videos/name] [--transcript=recording.srt]
  cut         Cut dead air, filler and retakes out of a recording (the original stays)
                monster cut recording.mp4 --transcript=recording.srt [--dry-run]
  retention   Name the scene where viewers left, from a YouTube Studio retention CSV
                monster retention spec.json retention.csv
  outliers    Rank collected videos by how far each beat its own channel
                monster outliers collected.json [--min=2]
  voice-file  Set up ~/.claude/youtube/voice.md, the voice /video writes in

  styles      The looks: list, search, show, save your own, preview
                monster styles [search words]           list styles, best matches first
                monster styles show <id>                the full style file
                monster styles add my-style.json        check and save your own style (extends a family or a style)
                monster styles preview <id>             a draft of the shared sample in that style
                monster styles colors photo.jpg         the main colours of a reference image
                monster styles remove <id>
  voices      The voice library
                monster voices list | providers
                monster voices install kokoro [--yes]     (English and Hindi; asks before downloading)
                monster voices install pocket [--language=fr]   (Pocket TTS: English and 6 European languages)
                monster voices cloud openai [--off]      (your own key in MONSTER_OPENAI_API_KEY; shows a notice and asks)
                monster voices add <name> --provider=kokoro --voice=af_heart --language=en [--sample=me.wav --consent="..."]

Narration, captions (.srt and .vtt) and music with dips under the voice come from the spec's
"narration" and "audio" fields. Fifteen looks come built in (monster styles); set "style" in the spec, and "brand" for your logo, colours and font.`;

const { positional, flags } = parseArgs(process.argv.slice(2));
const [command] = positional;

try {
  switch (command) {
    case 'install':
      await install(flags);
      break;
    case 'doctor': {
      const report = doctor(flags);
      process.exitCode = report.ok ? 0 : 1;
      break;
    }
    case 'uninstall': {
      const res = await uninstall(flags);
      process.exitCode = res.left.length && res.removed.length ? 1 : 0;
      break;
    }
    case 'new':
      newSpec(positional, flags);
      break;
    case 'validate':
      process.exitCode = validate(positional, flags).ok ? 0 : 1;
      break;
    case 'render':
      await render(positional, flags);
      break;
    case 'preview':
      await render(positional, flags, { preview: true });
      break;
    case 'voices':
      await voices(positional, flags);
      break;
    case 'hook':
      hook(positional, flags);
      break;
    case 'package':
      await packageCmd(positional, flags);
      break;
    case 'cut':
      await cut(positional, flags);
      break;
    case 'retention':
      await retention(positional, flags);
      break;
    case 'outliers':
      outliers(positional, flags);
      break;
    case 'voice-file':
      voiceFile(positional, flags);
      break;
    case 'styles':
      await styles(positional, flags);
      break;
    case 'still':
      await still(positional, flags);
      break;
    case undefined:
    case 'help':
    case '--help':
      console.log(HELP);
      break;
    default:
      if (flags.help) console.log(HELP);
      else {
        console.error(`Unknown command "${command}".\n\n${HELP}`);
        process.exitCode = 2;
      }
  }
} catch (err) {
  console.error(`\nmonster ${command}: ${err.message}`);
  process.exitCode = 1;
}
