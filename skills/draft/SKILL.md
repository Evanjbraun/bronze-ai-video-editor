---
name: draft
description: A low-res MP4 of the current edit in about 5 seconds (FFmpeg, no browser), with a burned-in timecode. Use to show the user a change; never render for that.
---
# Draft

`./edit skill draft <p> [--scale 540]` → `out/<p>-draft.mp4`

Built straight from index.html: every timed video at its trim, the audio with volume and fades, flap-title text in its window, the fade to black, and `time · frame` in the corner so notes can say "at 5.6 s".

Not drawn: other HTML graphics and camera moves. The live preview shows those:

`./edit preview <p>` prints a Studio URL. It plays the real composition with sound in the user's browser and reloads when a file changes. Start it once and leave it running while editing (with the page open it also runs a headless Chrome, about 0.75 GB in all); stop it with `./edit hf <p> preview --stop` when done.

**The loop:** edit → draft or preview → the user's notes (ask for all of them at once) → edit. Run `finish pre` and `ship` only after the user approves.
