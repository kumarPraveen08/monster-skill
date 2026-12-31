# Install monster-skill from this folder on Windows.
# Usage: powershell -ExecutionPolicy Bypass -File .\install.ps1 [--force] [--skip-python] [--skip-browser]
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error 'Node.js 20.11 or newer is needed. Get it from https://nodejs.org, then run install.ps1 again.'
  exit 1
}
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node bin/monster.mjs install @args
exit $LASTEXITCODE
