---
name: mix
description: Build the music ducking lane from a short spec, then measure the mix from a draft render or any file. Use for music plus dialogue.
---
# Mix

**Lane:** `./edit skill mix lane spec.json`, then paste the printed `data-volume=… data-automation='…'` onto `<audio id="music">`.

```json
{ "levels": [[0,9],[3.95,1],[36.44,-1],[36.47,-2.5],[54.75,-2],[55,-60]],
  "intake": "intake/intake.json",
  "place": { "07-not-even-close-baby": 39, "09-let-him-cook": [44,-13] },
  "duckDb": -13, "ramp": [0.1,0.15] }
```
- `levels` is the total music gain in dB, piecewise linear.
- Each placed clip's speech windows (paths relative to the spec) become ducks; ducks close together merge.

**Measure:** `skill mix measure <file>` reports format, decode errors, LUFS/LRA/true peak, clipping and a 0.5 s loudness timeline. `skill mix draft <project>` first renders a fast draft (~2 min), then deletes it.

Clip gain is capped at +12 dB (`data-volume` ≤ 3.98, silently clamped). For more, pre-gain the WAV with FFmpeg `volume=6dB`, after checking its peak.

Targets: −16 to −14 LUFS, true peak ≤ −1 dBTP, flat factor 0. Clips at about −15 LUFS need 10–13 dB of music duck under speech. Measure before frame review: editing index.html afterwards voids the review.
