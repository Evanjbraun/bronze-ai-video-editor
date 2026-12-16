#!/bin/sh
# Installs the engine's toolchain into .tools and .cache on macOS (Apple Silicon or Intel). Nothing is installed globally.
# Needs FFmpeg on PATH (brew install ffmpeg) and internet access once. Windows uses setup.ps1.
set -eu
root=$(cd "$(dirname "$0")" && pwd)
tools="$root/.tools"
mkdir -p "$tools"

for exe in ffmpeg ffprobe; do
  command -v "$exe" >/dev/null 2>&1 || { echo "$exe is not on PATH. Install FFmpeg (brew install ffmpeg), then open a new terminal." >&2; exit 1; }
done

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) node=node-v22.24.0-darwin-arm64 ;;
  Darwin-x86_64) node=node-v22.24.0-darwin-x64 ;;
  *) echo "setup.sh is for macOS; on Windows run setup.ps1." >&2; exit 1 ;;
esac

# Downloads $1 to $3 and checks it against its entry in the SHA-256 list at $2.
fetch_verified() {
  name=${1##*/}
  want=$(curl -fsSL "$2" | awk -v n="$name" '{ f = $NF; sub(/^\*/, "", f) } f == n { print $1; exit }')
  [ -n "$want" ] || { echo "No checksum for $name at $2." >&2; exit 1; }
  curl -fsSL -o "$3" "$1"
  got=$(shasum -a 256 "$3" | awk '{ print $1 }')
  [ "$got" = "$want" ] || { rm -f "$3"; echo "$name failed its SHA-256 check." >&2; exit 1; }
}

if [ ! -x "$tools/$node/bin/node" ]; then
  echo 'Installing portable Node 22.24.0...'
  fetch_verified "https://nodejs.org/dist/v22.24.0/$node.tar.gz" https://nodejs.org/dist/v22.24.0/SHASUMS256.txt "$tools/$node.tar.gz"
  tar -xzf "$tools/$node.tar.gz" -C "$tools"
  rm "$tools/$node.tar.gz"
fi

if [ ! -x "$tools/yt-dlp" ]; then
  echo 'Installing yt-dlp...'
  release=https://github.com/yt-dlp/yt-dlp/releases/latest/download
  fetch_verified "$release/yt-dlp_macos" "$release/SHA2-256SUMS" "$tools/yt-dlp"
  chmod +x "$tools/yt-dlp"
fi

if [ ! -f "$tools/hyperframes/node_modules/hyperframes/bin/hyperframes.mjs" ]; then
  echo 'Installing HyperFrames CLI 0.10.46...'
  mkdir -p "$tools/hyperframes"
  cp "$root"/scripts/cli/package.json "$root"/scripts/cli/package-lock.json "$tools/hyperframes/"
  # Portable Node first on PATH; npm's cache stays inside this folder.
  (cd "$tools/hyperframes" && PATH="$tools/$node/bin:$PATH" npm_config_cache="$root/.cache/npm" npm_config_update_notifier=false \
    npm ci --no-audit --no-fund)
fi

echo 'Installing headless Chrome...'
sh "$root/edit" hf . browser ensure
sh "$root/edit" doctor
echo 'Setup done. Next: ./edit new-project my-edit'
