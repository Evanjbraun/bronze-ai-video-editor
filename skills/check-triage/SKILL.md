---
name: check-triage
description: Turn the engine check into grouped findings, each with its known fix. Use after every check instead of reading check.json.
---
# Check triage

`./edit skill check-triage <project> [--run]`

`--run` re-runs the full gate first (1–2 min); otherwise it reads the saved `check.json`. Prints each audit's status, then findings grouped by code, each with a FIX line and up to 5 examples (selector, time, message, suggested color).

Fixes seen on real projects:
- `text_occluded` from an intentional strike or stamp: add `data-layout-allow-occlusion` to the covering element.
- `content_overlap` at a score swap: clear the old row before the new one enters.
- `line_unread`: land earlier or cut words. The closing line needs at least 2 s.
- `motion_appears_late` by one sample: loosen `bySec` by 0.2 s and prove the frame with `snapshot --at`.
- `container_overflow`: use `.tape.sm/.xs` or `.stamp.sm`.
- `timeline_track_too_dense` on a HUD or montage: keep it and note it in REVIEW.md.

Fix errors first, then warnings that hurt reading. Every kept warning gets a reason in REVIEW.md.
