---
name: scene-kit
description: Build a sports recap fast. Stylesheet, fonts, act backdrop, season HUD from CSV and per-beat scenes, auto-inserted into index.html.
---
# Scene kit

1. `./edit skill scene-kit init <p> --dur 55 --acts "0:gold,8:red,25:night,36.45:green!,52:gold" [--flash 36.4667]`
   Installs `skills/scene-kit/sports-recap.css` and the OFL fonts. Writes the backdrop and an index.html skeleton with markers (`@videos @scenes @hud @overlays @music @audio @camera`) and punch/shake helpers. `!` makes a flood instant.
2. `skill scene-kit hud <p> --csv season.csv --prefill 3 --at "4=8.45,10=36.45"`
   Builds the record, W/L pill strip and points chart. Each listed week flips at its time.
3. For each beat: `skill scene-kit scene <p> w4 --start 8 --dur 2 --clip 03-clarkson-oh-no --csv season.csv --week 4 --stamp "L #1@0.45" --tape "Oh no@1.3:loss"`
   Writes the scene, then inserts its host, muted video panel, WAV and camera punch.
   - Panels: `wide|43|full|trade|none`. Colors: `loss|win|gold|ink`.
   - `--tape "A@t;B@t2"` swaps captions; `--stamp "MAIN|SUB@t"` adds a sub-line.
   - `--replace` regenerates a beat.
   - Times are scene-local and mean "landed by".

For other beats (montage, matchup, score flips), write a scene in `compositions/` with the `sports-recap.css` classes. Then run `lint`.
