---
name: montage
description: Build a beat-cut montage (travel, vlog, highlight reel) from a short cut list: every shot, music, optional flap title and fade-out.
---
# Montage

1. `./edit skill music-map <song> --json projects/<p>/music-map.json [--hits 0-1.5]`.
2. Write `projects/<p>/cuts.csv`, one line per shot: `at,clip,in,move`.
   - `at`: seconds, `f12` (frame) or `b6` (beat 6). A cut runs until the next one.
   - `clip`: a file in `--from` (graded clips). `*` picks a random clip (seeded, no repeats within a run of `*`); `*` as `in` picks a random spot.
   - `move`: `push` (slow 6% zoom), `pull`, `punch` (drops) or `none`.
3. `./edit skill montage <p> --cuts cuts.csv --dur 20.32 --from inbox/<p>/graded --beats music-map.json --music assets/music/song.wav --gain 2.5 [--title TEXT --title-at b3 --title-until b6 --title-y 45 --title-size 200] [--fade-out b34]`

Beat and frame times land the cut on that frame. Stops on a missing clip or an in-point past the footage, and prints plan.md rows.

What works: one `*` flash per shutter click (the hits' frames); the title over a dark sky, gone on the drop; `punch` on the drop; then one shot per bar; `--fade-out` on the last bar fades picture and music to black.

Re-run after editing cuts.csv.
