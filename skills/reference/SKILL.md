---
name: reference
description: Break down a video the user wants to mimic in one command (recording junk, loop, cuts, frame grid, song map). Use first whenever there is a reference video.
---
# Reference

`./edit skill reference <video> [--project <p>] [--hits 0-2]`

Prints, and writes to `reference.md`:
- Format, and the real content span: a screen recording's frozen lead-in and its loop point (where the audio repeats) are cut off.
- Every cut in content time and the typical shot length; gaps under 0.3 s are flash cuts.
- Frame grids, two frames a second, labelled: open them to read titles, grade and framing.
- The song, one loop, mapped by music-map: BPM, drop, bars counted from the drop, and clicks such as camera shutters (`--hits`).

With `--project`, the song goes to `assets/music/reference-song.wav` and the map to `music-map.json`, ready for `montage`.

Sync to the song, not to the reference's cut times: a recording's timeline drifts. Flash cuts go on the hits, and shots change on bars.
