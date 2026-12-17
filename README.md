![Bronze AI Video Editor: a split-flap board flipping from BRAUN to BRONZE](.github/banner.png)

<p align="center">
  <a href="https://github.com/Evanjbraun/bronze-ai-video-editor/actions/workflows/smoke.yml"><img alt="tests" src="https://img.shields.io/github/actions/workflow/status/Evanjbraun/bronze-ai-video-editor/smoke.yml?branch=main&label=tests&style=flat-square"></a>
  <a href="LICENSE"><img alt="license: Apache-2.0" src="https://img.shields.io/github/license/Evanjbraun/bronze-ai-video-editor?style=flat-square&color=CD7F32"></a>
  <a href="#requirements"><img alt="platform: Windows | macOS" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS-CD7F32?style=flat-square"></a>
  <a href="https://github.com/heygen-com/hyperframes"><img alt="built on HyperFrames" src="https://img.shields.io/badge/built%20on-HyperFrames-CD7F32?style=flat-square"></a>
</p>

# Bronze AI Video Editor

An AI video editor for memes and short-form clips (1080x1920 Shorts, Reels and TikToks), built on [HyperFrames](https://github.com/heygen-com/hyperframes). You tell a coding agent (Claude Code, Codex) what the edit should be. It writes the edit as HTML and GSAP, checks it, reviews still frames and renders an MP4. Everything runs on your machine.

Think of Bronze as the starter tier: it covers the core of an AI edit, from the first questions to the final render. Each skill is a one-page guide and a small script, so it's easy to build on. Add your own skills for the videos you make.

<div align="center">

<sub>An example: I gave my agent 15 clips from my Japan trip and a video whose style I liked, and it quickly turned them into this. Unmute for sound.</sub>

https://github.com/user-attachments/assets/e1b6d79c-5253-4a50-b68b-0105be6ae240

</div>

## What it adds to HyperFrames

- **Guided start:** eight quick questions, then the agent sets everything up.
- **Mimic a video:** maps a reference's cuts, song beats and shutter clicks.
- **Find clips:** search YouTube by a quoted line and grab the moment.
- **Beat-synced montages:** every cut lands on the song's beat, frame-exact.
- **Live preview:** see each change in seconds; render once, after approval.
- **Film looks:** one-command color grades with a before/after preview.
- **Local and safe:** no telemetry, one render at a time, memory-guarded.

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

Or just ask your agent for a video: it starts with eight short questions (what it's for, where it's posted, length, feel, a video to mimic, footage, music, text), then sets up the project.

Put your footage in `inbox/my-edit` (for phone clips, `./edit skill compress <folder> --to inbox/my-edit` converts them), then ask your agent for the edit. It fills in `projects/my-edit/plan.md`, builds the scenes, and finishes with:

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
