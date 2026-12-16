---
name: music-map
description: Map a music bed in one command. Energy sections, frame-accurate drop onset, beat grid and gain hints. Use before timing cuts to a song.
---
# Music map

`./edit skill music-map <audio> [--fps 30] [--json out.json] [--hits 0-1.5]`

Outputs:
- **Sections:** each with LUFS and true peak, plus the gain needed for a music-only bed (−16 LUFS) or a bed under dialogue (−28).
- **Changes:** every rise or fall of 5 LU or more, refined to a 20 ms onset and a frame number.
- **DROP:** the rise into the loudest section, with its exact clip-switch time (`frame/30 − 0.017`) and the next 16 beats.
- **Bars:** every 4th beat from the drop. Cut there (`b10`, `b14`…) to land on the phrase, not mid-bar.
- **Hits** (`--hits a-b`): sharp clicks like camera shutters, with frames (`f4`), for flash cuts.

Lessons:
- A user's "drop around 0:36" is approximate (measured: 36.48). Land the hit on the measured frame.
- Sync to the song, not a reference video's cuts: a screen recording's timeline drifts.
- Quiet intros need a base boost (`data-volume` up to 3.98, i.e. +12 dB). Shape the rest with `skill mix lane`.
