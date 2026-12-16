# Bronze AI Video Editor

An AI video editor for memes and short-form clips (1080x1920 Shorts, Reels and TikToks), built on [HyperFrames](https://github.com/heygen-com/hyperframes). You tell a coding agent (Claude Code, Codex) what the edit should be. It writes the edit as HTML and GSAP, checks it, reviews still frames and renders an MP4. Everything runs on your machine.

## What it adds to HyperFrames

- **Finding clips:** search YouTube, find a clip by a quoted line in its captions, scan a clip as a time-labelled contact sheet, and turn GIFs into seekable sprite strips (`skill source`).
- **A guarded finish:** check, frames, review sheets, render and deliver in order. Rendering needs a fresh review receipt (`skill finish`).
- **Memory safety:** one engine run at a time. It closes idle warm-check processes and orphaned headless Chrome, and refuses to start when free memory is low.
- **Fully local:** tools, caches and config stay inside this folder. Telemetry, update checks and sign-in are off.
- **Short agent manual:** `AGENTS.md` plus one short skill per step, so the agent follows the same loop with fewer tokens.

## Requirements

- Windows 10 or 11 (PowerShell 5.1 or later), or macOS on Apple Silicon or Intel.
- FFmpeg and ffprobe on PATH: `winget install Gyan.FFmpeg` on Windows, `brew install ffmpeg` on macOS.
- Free memory while checking or rendering: 6 to 8 GB of commit memory on Windows, 2 to 3 GB available on macOS.

## Setup

Windows (PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

macOS (Terminal):

```sh
sh setup.sh
```

Setup installs into `.tools` and `.cache` only: portable Node 22.24.0, the pinned HyperFrames CLI 0.10.46 (from `scripts/cli/package-lock.json`), yt-dlp and headless Chrome. Node and yt-dlp are checked against their published SHA-256 sums.

## Quick start

The same commands work in PowerShell, Git Bash and the macOS Terminal:

```sh
./edit new-project my-edit
```

Put your footage in `inbox/my-edit`, then ask your agent for the edit. It fills in `projects/my-edit/plan.md`, builds the scenes, and finishes with:

```sh
./edit skill finish pre my-edit    # check, frames, review sheets
./edit skill finish ship my-edit   # review receipt, render, compare
```

The video is written to `out/my-edit.mp4`. Every command is in `AGENTS.md`, and every skill in `skills/README.md`.

`sh scripts/smoke.sh` checks an install end to end by rendering the template. GitHub Actions runs it on Windows and macOS for every push.

## Media rights

`skill source` downloads with yt-dlp. Only download and publish footage, music and memes you have the right to use. Each download goes into its own new folder and is treated as untrusted.

## License

Apache-2.0, see `LICENSE`. Third-party parts are listed in `NOTICE`. Not affiliated with HeyGen.
