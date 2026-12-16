---
name: music-map
description: Map a music bed in one command. Energy sections, frame-accurate drop onset, beat grid and gain hints. Use before timing cuts to a song.
---
# Music map

`./edit skill music-map <audio> [--fps 30] [--json out.json]`

Outputs:
- **Sections:** each with LUFS and true peak, plus the gain needed for a music-only bed (−16 LUFS) or a bed under dialogue (−28).
- **Changes:** every rise or fall of 5 LU or more, refined to a 20 ms onset and a frame number.
- **DROP:** the rise into the loudest section, with its exact clip-switch time (`frame/30 − 0.017`) and the next 16 beats.

Lessons:
- A user's "drop around 0:36" is approximate; the measured onset was 36.48. Keep a requested cut time if the brief insists, but land the hit (flash, stamp, record flip) on the measured frame.
- Cut on listed beats and land stamps on them.
- Quiet intros need a base boost (`data-volume` up to 3.98, i.e. +12 dB). Shape the rest with `skill mix lane`.
