---
name: finish
description: The whole end of an edit (check, frames, review pack, reviewed, render, deliver), one engine process at a time with a memory guard and cleanup. Use once the edit is done.
---
# Finish

1. `./edit skill finish pre <p> ["extra times"]`: check (prints triage and stops on failure), fresh frames, `snapshot --review`, review-pack. Prints the images to open.
2. Open every image. Fix anything wrong, then run `pre` again.
3. `./edit skill finish ship <p> [export dir] [--force]`: `reviewed`, `render`, review-pack (open `compare-*`) and, given a dir, `deliver`.

**Guard (before each run):**
- Closes idle `warmCheck.js` and orphaned headless Chrome.
- Refuses a second engine run.
- Refuses on low memory (Windows commit 6 GB, ship 8; macOS available 2, ship 3), naming top users.

**Cleanup (after every step):** the same close-out, then reports leftovers.

**Why:** `check` and `render` keep Chrome alive for about 5 minutes, and stopping a background task orphans it. Overlapping runs can exhaust memory and crash other apps.

**Rules:**
- Foreground only. Never run two at once.
- Finish plan.md edits before `pre`; any later edit voids the receipt.
- `ship` attests you opened the stills.
