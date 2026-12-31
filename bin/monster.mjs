#!/usr/bin/env node
import { install } from '../src/commands/install.mjs';
import { doctor } from '../src/commands/doctor.mjs';
import { uninstall } from '../src/commands/uninstall.mjs';
import { parseArgs } from '../src/lib/ui.mjs';
import { render, still, validate } from '../src/commands/video.mjs';
import { voices } from '../src/commands/voices.mjs';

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

  validate    Check a spec and explain any problems
                monster validate spec.json [--json]
  preview     Fast low-res draft plus a strip of key frames
                monster preview spec.json [--out=file.mp4]
  render      Final video
                monster render spec.json [--out=file.mp4] [--format=mp4,webm,gif] [--workers=N] [--gl=angle] [--silent]
  still       Single frames as PNG
                monster still spec.json --frame=0,45 [--scale=0.5]

  voices      The voice library
                monster voices list | providers
                monster voices install kokoro [--yes]     (English and Hindi; asks before downloading)
                monster voices add <name> --provider=kokoro --voice=af_heart --language=en [--sample=me.wav --consent="..."]

Narration, captions (.srt and .vtt) and music with dips under the voice come from the spec's
"narration" and "audio" fields. Fourteen looks come built in: see styles/ and set "style" in the spec.`;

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
