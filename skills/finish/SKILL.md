---
name: finish
description: Check, review, render and deliver, one engine process at a time, guarded. Use only after the user approves the preview.
---
# Finish

Never render to show a change: use `draft` or the live preview. Run this once the user approves.

1. `./edit skill finish pre <p> ["extra times"] [--full]`: check (prints triage, stops on failure), required stills, and a review of **only what changed** since the last `pre` (none for audio-only edits). A first run, `--full`, or a style or script change re-checks every seam.
2. Open every image listed; fix, then `pre` again.
3. `./edit skill finish ship <p> [export dir] [--force] [--workers 2]`: `reviewed`, `render`, `compare-*`, `deliver`. Each worker is a Chrome (~256 MB); 4 took a 20 s montage from 75 to 69 s.

**Guard:** closes idle warm checks and orphaned Chrome, refuses a second engine run, refuses on low memory (Windows commit 6 GB, ship 8; macOS available 2, ship 3).

**Cleanup:** the same close-out after every step.

**Rules:**
- Foreground, one at a time.
- Any edit after `pre` voids the receipt.
- `ship` attests you opened the stills.
- After the user approves the render: `skill wrap`, once.
