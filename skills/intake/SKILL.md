---
name: intake
description: One-pass media intake for clips, WAVs and music. Probe, loudness, speech windows and one combined contact sheet. Use before planning any edit.
---
# Intake

`./edit skill intake <dir|file>... [--out dir] [--frames 6]`

Prints one table: duration, resolution, codec, LUFS, true peak and active/speech windows. Writes `intake.json`, `intake.md` and `sheet-N.png` (8 clips per sheet, 6 timestamped frames each) to `.tmp/intake`.

Use it to:
- **See clips cheaply.** Open only the sheets: one image read per 8 clips, not one per clip.
- **Read framing at a glance.** Pillarboxed 4:3 → `--panel 43`. Also spot letterboxing, burned-in subtitles, and where faces sit (stamps go lower-left, away from faces).
- **Skip manual RMS work.** Feed speech windows straight into `skill mix lane` (keys `intake` + `place`).
- **Plan gain.** Spot clips already matched (about −15 to −17 LUFS) versus ones needing gain.

Windows are 100 ms RMS above (p90 − 12 dB), with gaps under 0.25 s merged. Files over 20 s are skipped: use `music-map`.

Then copy the chosen media into `projects/<p>/assets/{clips,clip-audio,music}`. Never modify originals; check hashes against any manifest.
