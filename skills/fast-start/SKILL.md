---
name: fast-start
description: Read first on any edit job. Compressed engine rules, the fastest command path, and gotchas that cost time on real projects.
---
# Fast start

Read this, plan.md and each step's skill. `.agents` references only on failure.

**Path:** `create-video` → `reference` (if mimicking) → `source` / `compress` → `intake` → `grade` → `music-map` → plan.md → `montage` or `scene-kit` → `lint` → **`preview` + `draft` until the user approves** (all notes per round) → `finish pre` → `finish ship` → `wrap`.

**Contract:**
- Timed elements need `class="clip"` + `data-start/duration`.
- Host id = composition id = timeline key. Animate children, never the clip.
- Videos are `muted`; their WAV plays once as `<audio>`.

**Gotchas:**
- Second and later tweens on an element: `immediateRender:false`.
- Hits land by F/30.
- Paint order: CSS z-index, not track index.
- Lines ≥30 px need 0.4 s on screen, so space counters ≥13 frames apart.
- Text below y 1248 warns: deliberate HUD → `data-layout-allow-safe-zone`.
- Images: CSS backgrounds, not `<img>`. GIFs → `source sprite`.
- Clip gain caps at +12 dB.
- Engine steps: foreground, one at a time.
- Local @font-face fonts only.
