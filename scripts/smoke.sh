#!/bin/sh
# Smoke test after setup: make a project from the template, then run the guarded finish (check, frames,
# review sheets, render). CI runs it on macOS and in Git Bash on Windows. It records a review receipt
# without anyone looking at the stills, which only a test may do.
set -eu
cd "$(dirname "$0")/.."
name=${1:-smoke}
sh ./edit new-project "$name"
cat > "projects/$name/plan.md" <<'EOF'
# Edit plan

- Goal and vibe: smoke test of the template title card
- Format: 1080x1920, 30fps, target length: 25 seconds
- Music file and beat/drop timestamps: none
- Punchline moments: none
- Notes: template only, no footage.
EOF
sh ./edit lint "$name"
sh ./edit skill finish pre "$name"
sh ./edit skill finish ship "$name"
sh ./edit probe "out/$name.mp4"
