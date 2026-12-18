# Local short-form video engine

Reusable HyperFrames 0.10.46 engine for TikTok-style meme edits. All authoring, preview, checking and rendering run locally. Do not sign in, create accounts, upload, publish, use paid media APIs, or send telemetry. The engine is self-contained: tools (`.tools/`), caches and project history (`.cache/`), config (`.config/`) and temp (`.tmp/`) live inside this folder. New files, dependencies, caches, profiles and temporary files stay inside it.

Read this manual, then the project's `plan.md` and `REVIEW.md` if present. The current plan is authoritative. If the user changes the plan, update the composition and repeat frame review.

## Tools and installed skills

The engine runs on Windows and macOS. `setup.ps1` (Windows) or `setup.sh` (macOS) installs everything below except FFmpeg.

- Portable Node v22.24.0: `.tools/node-v22.24.0-<win-x64|darwin-arm64|darwin-x64>/`. HyperFrames needs Node 22.19 or later; a system Node may be older.
- Pinned CLI: `.tools/hyperframes/node_modules/hyperframes/`, version 0.10.46, Apache-2.0, installed from `scripts/cli/package-lock.json`.
- yt-dlp: `.tools/yt-dlp.exe` (Windows) or `.tools/yt-dlp` (macOS), used by `skill source`.
- FFmpeg/ffprobe: existing executables on PATH. `scripts/env.mjs` supplies explicit paths.
- Chrome headless shell: `.cache/hyperframes/chrome/`, installed with documented `browser ensure`.
- Read `.agents/skills/hyperframes/SKILL.md` first, then `hyperframes-cli/SKILL.md`, `hyperframes-registry/SKILL.md` and `media-use/SKILL.md` as relevant. References live alongside them. For vertical edits read `hyperframes/references/types/vertical.md`, `format.md`, `motion.md` and `review.md`.
- These user constraints override skills' default landscape, sign-in, cloud, telemetry, usage-note and publishing suggestions. Requested local MP4 renders require no further permission question.

## Commands

Run `./edit <command>` from this directory. It runs `edit.ps1` in PowerShell and the `edit` shell script on macOS or in Git Bash; calling either by its full path works from anywhere. File arguments resolve from the caller's current directory; project names resolve under this engine's `projects/`.

| Command | Purpose |
| --- | --- |
| `./edit new-project my-edit` | Copy `_template`, create assets/compositions/frames and `inbox/my-edit`, copy local runtime/font/caption CSS. Refuses existing names. |
| `./edit probe ./inbox/my-edit/clip.mp4` | ffprobe duration, dimensions, fps, codec, audio presence and size. |
| `./edit cut ./inbox/my-edit/clip.mp4 1.2 4.8 ./projects/my-edit/assets/reaction.mp4` | Re-encode an exact source interval with FFmpeg, H.264/AAC, 30fps. Times are decimal seconds. Refuses overwrites and outputs in inbox/library. |
| `./edit lint my-edit` | Fast structural lint while authoring. |
| `./edit check my-edit` | Full lint/runtime/layout/contrast/motion/audio gate; save check.json. |
| `./edit preview my-edit` | Persistent local browser editor; prints its URL. No browser opening, so it does not touch the user's normal browser profile. Verify HTTP 200. Closes itself after 2 hours with no change to the project's files (Studio saves every edit to them, so nothing is lost): `--idle <minutes>` or `PREVIEW_IDLE_MINUTES` changes that, `0` keeps it open. Log: `.tmp/preview-idle-<project>.log`. |
| `./edit frames my-edit "1,4.2,8.4"` | Render stills into frames/. Always includes first/last frame and ALL punchline times from the plan. |
| `./edit reviewed my-edit` | Record that you actually OPENED and inspected every required still. Never run this before viewing. A local review receipt, not a permission request. |
| `./edit render my-edit` | Require fresh frame review, check, render out/my-edit.mp4, verify ffprobe metadata, decode delivery stills, print duration/dimensions/fps/size. |
| `./edit doctor` | Diagnose required tools. Missing optional transcription/TTS/MusicGen/Docker is fine. |
| `./edit hf my-edit snapshot --review --output frames/review --json` | Pass documented CLI args to the pinned local CLI for a project; use `.` for engine root. |
| `./edit hf my-edit preview --stop` | Explicitly stop a preview when no longer needed. |
| `./edit skill <name> [args]` | Run a repo-local shortcut from `skills/` (create-video, reference, source, compress, intake, grade, montage, draft, wrap, music-map, scene-kit, mix, check-triage, review-pack, finish, deliver). |

Helpers: `scripts/editor.mjs` implements commands, `scripts/env.mjs` confines cache/config/temp and disables telemetry, and the `edit` launchers select portable Node. Do not run the system's Node for this engine.

These helpers use the already-installed CLI outside the composition's dependency tree. The upstream skill launcher strips all `npm_config_*` variables and starts npm from the user's home, ignoring the workspace-cache boundary. Use these helpers instead. Do not modify installed skills to circumvent that behavior.

## Skills (fast path)

For a new video, start with `skills/create-video/SKILL.md`: it asks the user eight short kickoff questions and saves the answers as `brief.md`. **Never render to show the user a change.** Start `./edit preview <p>` once (it reloads on every save) and give the user its URL, and send `./edit skill draft <p>` (an MP4 in about 5 s) when they want a file. Ask for all their notes in one round. Run `finish pre` and `finish ship` once, after they approve; `pre` then reviews only what changed. When the user approves the final video, finish with `skills/wrap/SKILL.md`: it archives the project and cleans up, once. Then read `skills/fast-start/SKILL.md` and use the skill for each step (`skills/README.md`). They replace hand-written FFmpeg analysis, scene boilerplate, check.json parsing and one-by-one image reviews, and they still follow this manual: review receipts, checks and render gates are unchanged.

## Standard production loop

1. Read/fill `plan.md` BEFORE building; remove TODOs. Required syntax: `- Format: 1080x1920, 30fps, target length: 25 seconds` and `- Punchline moments: 4.25, 8.4` or `none`. Punchlines are exact decimal seconds inside the duration. Maintain the music/beat/drop timestamps, timeline table and notes. Identify people and actual scores; do not invent them.
2. Probe every input. Copy originals from inbox/library to project assets; prepare trimmed copies with FFmpeg. Record original filenames and source offsets. Never modify originals in inbox or reuse-library originals. Do not rename, move or delete user footage.
3. Reuse the skills' presets (looks, flap title, sports kit) before inventing new ones; a preset used by one skill lives in that skill's folder, with usage and attribution. Copy chosen styles, fonts, music and SFX into project assets/compositions so projects are portable.
4. Build index.html from the plan. Explicit root: 1080x1920, data-fps=30, exact data-duration. Mount one scene per file under compositions; root holds hosts/media/audio. Scene files contain markup/styles/scripts inside a template and style their root as #root. Host ID, composition ID and timeline key match. Use one finite paused timeline per composition, register on window.__timelines AFTER building. Never manually nest registered scene timelines.
5. Lint after the first HTML pass. Run full check after the last edit. Fix all errors and inspect warnings; document deliberate warnings in REVIEW.md. Skipped browser audits are not passes.
6. Start preview and confirm its printed HTTP URL returns 200. It is the user's review tool: share the URL after every change instead of rendering. Keep it alive through review; stop afterward. Requested MP4 delivery does not require another approval pause. All composition assets/scripts/fonts must be local; no render-time CDN dependencies.
7. BEFORE final rendering export stills at EVERY punchline and at the start and final actual frame. Also sample every scene midpoint and both sides of transitions. Run snapshot --review for beat/seam/phone sheets. OPEN ALL required stills with an image-viewing tool. Fix cropped text, wrong assets, contrast, blank footage and timing; then resnapshot changed work. Stills cannot prove continuous playback: sample motion between beats. Only then run reviewed. Plan/HTML/config/motion/asset changes invalidate the fingerprint and require fresh review; helpers enforce this.
8. Render H.264 MP4/yuv420p at 1080x1920, 30fps to out/. Verify duration/resolution/fps/codec using ffprobe and report actual values. The helper saves out/<name>.report.json and decoded delivery stills under frames/rendered/. OPEN those and compare against snapshots. Measure audio presence/levels; do not claim to have heard sound or watched playback. Write REVIEW.md with creative decisions, verification, deliberate warnings and limits.

## Caption, media and timing rules

- Captions are large, high-contrast, 1-4 words per beat, normally 56-88 px. Shorten wording before shrinking type. Use an outline or opaque backing.
- Current conservative social safe box: x=120..888 and y=288..1248; below y=840 the right edge narrows to x=780. Place key copy at x=140..760 and y=320..1200, including the full caption backing. Backgrounds may bleed. Check with --safe-zone tiktok and inspect pixels; platform UI can change.
- Timed visuals have stable IDs, .clip, data-start/data-duration. Group non-overlapping items on the same lane; CSS z-index controls paint order. Animate a child, never a timed clip's display/visibility/autoAlpha. Explicitly size roots/hosts.
- No wall clocks, unseeded randomness, infinite loops, autoplay, imperative media play/pause/seek. Video is muted playsinline or declares data-has-audio=true. Every audio element has an ID. Asset paths are relative assets/... in scene files too.
- Video/audio offsets use data-media-start. data-playback-start on video can desynchronize rendered audio; reserve that attribute for nested composition offsets.
- Keep audio finite, gains explicit, and music lower than voice/SFX punchlines. Measure clipping. No AI-generated voice or external music service is required.
- Export an actual still for a mid-source freeze frame; place it as an image. Speed ramps use the documented rate automation, never imperative playbackRate changes.
- Custom fonts need local @font-face files. Use the copied GSAP runtime. Footage grades/filters use documented media-treatment commands; do not improvise unsupported CSS filters.

## Catalog reuse

Documented syntax: `npx hyperframes catalog --query "flash transition" --json`, then `npx hyperframes add <block>` for transitions, overlays, charts and captions. In this engine use the isolated equivalents:

```powershell
./edit hf my-edit catalog --query "flash transition" --json
./edit hf my-edit add editorial-flash-overlay --no-clipboard --json
```

Catalog source downloads need network once; rendering the installed source is local. Inspect downloads, localize scripts/fonts and preserve attribution. Blocks install into compositions, components into compositions/components. Add prints a mount snippet. Adapt standalone full HTML to the nested template contract. The flash overlay source is skills/scene-kit/editorial-flash-overlay.html.

## Known setup pitfalls

- Sources: https://hyperframes.heygen.com/llms.txt, https://hyperframes.heygen.com/packages/cli, https://hyperframes.heygen.com/reference/html-schema, https://github.com/heygen-com/hyperframes.
- init rejects nonempty directories. The engine root is a portrait init scaffold adapted to this manual and template. The four core HyperFrames skills in `.agents/skills` are vendored at the commit in `skills-lock.json` (Apache-2.0).
- A long install path can make a Git checkout fail. Use a process-only `git -c core.longpaths=true`. Never change global Git configuration.
- doctor can say ok:true while renderReady:false because Chrome is not downloaded. Run the isolated hf . browser ensure and recheck; optional Docker/voice/transcription tools are not required.
- add copies snippets to the clipboard by default. Always pass --no-clipboard.
- The CLI derives the preview label from PWD, which a host shell may leave set to an ancestor. Helpers set PWD and HYPERFRAMES_PLUGIN_CWD to the actual project; use the URL printed by the helper.
- Motion assertions require one exact selector per assertion; a shared caption class is ambiguous. Use the caption word element's unique ID.
- Windows PowerShell 5 can turn redirected native stderr progress into terminating errors under ErrorActionPreference=Stop. edit.ps1 switches to Continue for Node, then propagates its actual exit status. Keep that behavior when adding logging.
- Quote comma-separated ranges/timestamps in PowerShell, for example snapshot --range '3.8,4.4'. Unquoted commas can become multiple arguments.
- Long GOPs can trigger a sparse-keyframe warning and slow preview seeking; final frame extraction/rendering is unaffected. The cut helper uses a maximum 30-frame GOP at 30fps.
- snapshot --keep preserves older stills. frames/capture.json identifies current evidence. Never certify stale stills. The final frame is duration minus 1/30; clips exclude their end timestamp.
- Only a nonempty, metadata-verified MP4 plus inspected decoded frames proves delivery. Preserve the originals and review evidence.
