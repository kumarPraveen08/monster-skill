#!/usr/bin/env node
import { install } from '../src/commands/install.mjs';
import { doctor } from '../src/commands/doctor.mjs';
import { uninstall } from '../src/commands/uninstall.mjs';
import { parseArgs } from '../src/lib/ui.mjs';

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

Coming next: render, preview, styles.`;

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
