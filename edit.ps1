param([Parameter(ValueFromRemainingArguments = $true)][string[]]$EditorArgs)
# Runs the engine with its portable Node on Windows. macOS and Git Bash use ./edit instead.
$node = Join-Path $PSScriptRoot '.tools/node-v22.24.0-win-x64/node.exe'
if (-not (Test-Path -LiteralPath $node)) { Write-Host 'Portable Node is missing from .tools: run setup.ps1.'; exit 1 }
# Windows PowerShell 5 treats redirected native stderr as an ErrorRecord.
# HyperFrames writes normal render progress there; use its actual exit status.
$ErrorActionPreference = 'Continue'
& $node "$PSScriptRoot/scripts/editor.mjs" @EditorArgs
exit $LASTEXITCODE
