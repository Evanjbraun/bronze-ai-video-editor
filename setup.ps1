# Installs the engine's toolchain into .tools and .cache. Nothing is installed globally.
# Needs Windows 10/11, PowerShell 5.1+, FFmpeg on PATH and internet access once.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # the progress bar makes downloads very slow on PowerShell 5
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = $PSScriptRoot
$tools = Join-Path $root '.tools'
New-Item -ItemType Directory -Force -Path $tools | Out-Null

foreach ($exe in 'ffmpeg.exe', 'ffprobe.exe') {
  if (-not (Get-Command $exe -ErrorAction SilentlyContinue)) {
    throw "$exe is not on PATH. Install FFmpeg (for example: winget install Gyan.FFmpeg), then open a new terminal."
  }
}

# Downloads $Url to $Out and checks it against its entry in the release's SHA-256 list.
function Save-Verified([string]$Url, [string]$SumsUrl, [string]$Out) {
  $name = $Url.Split('/')[-1]
  $sums = Join-Path $tools 'sums.txt'
  Invoke-WebRequest -UseBasicParsing -Uri $SumsUrl -OutFile $sums
  $line = Get-Content -LiteralPath $sums | Where-Object { ($_ -split '\s+')[-1].TrimStart('*') -eq $name } | Select-Object -First 1
  Remove-Item -LiteralPath $sums
  if (-not $line) { throw "No checksum for $name at $SumsUrl." }
  Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Out
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Out).Hash -ne ($line -split '\s+')[0]) {
    Remove-Item -LiteralPath $Out
    throw "$name failed its SHA-256 check."
  }
}

$node = 'node-v22.24.0-win-x64'
if (-not (Test-Path -LiteralPath (Join-Path $tools "$node/node.exe"))) {
  Write-Host 'Installing portable Node 22.24.0...'
  $zip = Join-Path $tools "$node.zip"
  Save-Verified "https://nodejs.org/dist/v22.24.0/$node.zip" 'https://nodejs.org/dist/v22.24.0/SHASUMS256.txt' $zip
  Expand-Archive -LiteralPath $zip -DestinationPath $tools -Force
  Remove-Item -LiteralPath $zip
}

if (-not (Test-Path -LiteralPath (Join-Path $tools 'yt-dlp.exe'))) {
  Write-Host 'Installing yt-dlp...'
  $release = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download'
  Save-Verified "$release/yt-dlp.exe" "$release/SHA2-256SUMS" (Join-Path $tools 'yt-dlp.exe')
}

$cliDir = Join-Path $tools 'hyperframes'
if (-not (Test-Path -LiteralPath (Join-Path $cliDir 'node_modules/hyperframes/bin/hyperframes.mjs'))) {
  Write-Host 'Installing HyperFrames CLI 0.10.46...'
  New-Item -ItemType Directory -Force -Path $cliDir | Out-Null
  Copy-Item -Path (Join-Path $root 'scripts/cli/package*.json') -Destination $cliDir
  # Portable Node first on PATH; npm's cache stays inside this folder.
  $env:PATH = "$(Join-Path $tools $node);$env:PATH"
  $env:npm_config_cache = Join-Path $root '.cache/npm'
  $env:npm_config_update_notifier = 'false'
  Push-Location $cliDir
  $ErrorActionPreference = 'Continue' # npm writes warnings to stderr; judge it by its exit code
  & (Join-Path $tools "$node/npm.cmd") ci --no-audit --no-fund
  $code = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  Pop-Location
  if ($code) { throw "npm ci failed ($code)." }
}

Write-Host 'Installing headless Chrome...'
& (Join-Path $root 'edit.ps1') hf . browser ensure
if ($LASTEXITCODE) { throw 'browser ensure failed.' }
& (Join-Path $root 'edit.ps1') doctor
if ($LASTEXITCODE) { throw 'doctor reported a problem.' }
Write-Host 'Setup done. Next: ./edit new-project my-edit'
