---
name: wrap
description: Last step. Once the user approves the final video, pack the project into archive/<project>/ and clean up the working files.
---
# Wrap

Run after `finish ship`, once the user says the video is final:

`./edit skill wrap <project> [--web-mb 8] [--keep]`

Writes `archive/<project>/`:
- `<project>.mp4`: the final video, hash-checked.
- `<project>-web.mp4` and `-web.webm`: copies under 8 MB (GitHub takes up to 10) (WebM is sharper; upload it to a GitHub README).
- `<project>-preview.webp`: a silent looping preview (`--preview 0-6`) a README shows inline.
- `<project>-project.zip`: the project folder, enough to re-render.
- `<project>-work.zip`: footage, intermediates, review sheets, the render.
- `README.md` (contents, SHA-256) and `LESSONS.md`.

It checks every zip holds every file before deleting the working copies (`--keep` skips deleting), clears engine temp files and closes leftover processes.

Then fill in `LESSONS.md`: what slowed the edit, what you fixed, what to fix next.

To edit again: `./edit skill wrap restore <project>`.
