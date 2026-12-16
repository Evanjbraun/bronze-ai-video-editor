---
name: deliver
description: Hand off a finished video. Verify the MP4, copy it and its report with a SHA-256 check, write a readable render report. Use after render.
---
# Deliver

1. `./edit render <p>`. It needs a fresh review receipt and a passing check; about 2.5 min for 55 s.
2. `./edit skill review-pack <p>`, then open `compare-*` (snapshot vs MP4).
3. `./edit skill deliver <p> "<dest dir>" [--force]`:
   - measures format (1080x1920, 30 fps, H.264 yuv420p), full-decode errors, LUFS/LRA/true peak and clipping;
   - refuses a failing file unless `--force`;
   - copies `out/<p>.mp4` and `.report.json`, verifies SHA-256, and writes `<p>.render-report.md`.
4. Update `projects/<p>/REVIEW.md`: creative calls, what was measured versus looked at, weakest moments, warnings kept and limits (audio measured, not heard).
5. Stop what you started: `./edit hf <p> preview --stop`, and kill `warmCheck.js` if the folder must move.

Report to the user: MP4, project, preview URL (if running) and REVIEW.md paths; actual duration, size and fps; loudness; limitations.
