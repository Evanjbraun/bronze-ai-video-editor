---
name: fast-start
description: Read first on any edit job. Compressed engine rules, the fastest command path, and gotchas that cost time on real projects.
---
# Fast start

Read this, the project's plan.md/REVIEW.md and each step's skill. Open `.agents` references only if something fails.

**Path:** `new-project` → `skill source` (find, get, lines, scan) → `skill intake` → `skill music-map` → plan.md → `skill scene-kit` → `lint` → `skill mix draft` → `skill finish pre` → open images → `skill finish ship`.

**Contract:**
- Timed elements need `class="clip"` + `data-start/duration`.
- Host id = composition id = timeline key. Animate children, never the clip.
- Videos are `muted`; their WAV plays once as `<audio>`.

**Gotchas:**
- Second and later tweens on an element: `immediateRender:false`.
- Hits land by F/30.
- Paint order is CSS z-index, not track index.
- Lines ≥30 px need 0.4 s on screen, so space counters ≥13 frames apart.
- Text below y 1248 warns: deliberate HUD → `data-layout-allow-safe-zone`.
- Images go in CSS backgrounds, not `<img>`. GIFs → `source sprite`.
- Clip gain caps at +12 dB.
- Engine steps: foreground, one at a time. Edit plan.md before `finish pre`.
- Local @font-face fonts only.
