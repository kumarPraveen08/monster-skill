#!/bin/sh
# Install monster-skill from this folder on macOS or Linux.
# Usage: ./install.sh [--force] [--skip-python] [--skip-browser]
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20.11 or newer is needed. Get it from https://nodejs.org, then run ./install.sh again." >&2
  exit 1
fi
npm ci --no-audit --no-fund
node bin/monster.mjs install "$@"
