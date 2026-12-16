---
name: compress
description: Make phone and camera clips edit-ready. Run once you have the user's folder of clips.
---
# Compress

`./edit skill compress <dir|file>... --to inbox/<p> [--short 1080] [--fps 30] [--force]`

Loops through every video, one at a time, writing `<name>.mp4` and `compress.json` to `--to`:
- H.264 with a keyframe every second, so seeks don't freeze.
- iPhone HDR tone-mapped to SDR.
- Short side ≤1080, constant frame rate, AAC stereo.
- Location metadata removed; capture times kept in `compress.json`.

Skips finished files unless `--force`. Never touches originals. Then run `intake` on `--to`.
