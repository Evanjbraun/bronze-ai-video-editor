---
name: grade
description: Give footage a film look (color, glow, grain, vignette) from a named preset. Use after compress, before building scenes.
---
# Grade

1. `./edit skill grade <dir|file>... --preview [--look cozy-night] [--at 1.5]` writes one sheet: before on top, after below. Open it and judge against the reference.
2. `./edit skill grade <dir|file>... --to <dir> [--look cozy-night] [--force]` writes graded H.264 copies, keyframe every second, audio untouched.

Looks are one-line FFmpeg filter graphs in `skills/grade/looks/<name>.txt`. To match a reference, copy one, tune it on `--preview`, and save it under a new name.

`cozy-night`: warm cream highlights, teal-black shadows, glow around lights, fine grain, soft vignette. Built for night city footage.

Grade footage only: titles and graphics stay on top, ungraded.
