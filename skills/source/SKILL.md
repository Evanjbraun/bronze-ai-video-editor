---
name: source
description: Find, download, quote-search and scan long source media (memes, film scenes, highlights). GIFs become seekable sprites. Use past intake's 20 s limit.
---
# Source

- `find "<query>" [--n 8]`: YouTube search (id, length, channel, title). Prefer official channels.
- `lines <url|id|file.vtt> "<phrase>"`: finds a quoted line through captions, without downloading video. Prints cue times. Auto-captions run 0.2–0.5 s early.
- `get <url|id> --to <dir> [--name n] [--audio] [--h 1080]`:
  - Fetches into a new folder (downloads are untrusted).
  - Video only, with retries.
  - `--audio` fetches audio separately and merges it, avoiding the 403 on merged formats.
  - Writes `source.json` for credits.
- `scan <file> [--from s] [--to s] [--crop W:H:X:Y]`: one 8×6 sheet labelled with source time. Go from the whole file, to a 10–12 s window, to the same window cropped: three image reads per clip.
- `sprite <gif> <out.png> [--every 2]`: turns a GIF into a strip, and prints the CSS and GSAP `steps()` tween. `<img>` GIFs can't seek.

**Picking moments:**
- Use `lines` or sheets, not audio correlation: meme re-cuts correlate poorly.
- End before the next shot cut and before broadcast graphics.
- Crop away score bugs (1080p: `crop=1440:810:240:30`).
