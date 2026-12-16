# Bronze AI Video Editor

An AI video editor for memes and short-form clips (1080x1920 Shorts, Reels and TikToks), built on [HyperFrames](https://github.com/heygen-com/hyperframes). You tell a coding agent (Claude Code, Codex) what the edit should be. It writes the edit as HTML and GSAP, checks it, reviews still frames and renders an MP4. Everything runs on your machine.

<p align="center">
  <a href="docs/demo/japan-trip.webm"><img src="docs/demo/japan-trip-preview.webp" width="300" alt="The demo's first six seconds: flash cuts on camera-shutter clicks, a split-flap JAPAN title over Dotonbori, then the drop on Shinjuku's 3D cat billboard"></a>
</p>

**Made with this tool:** 15 iPhone clips from a Japan trip, edited into 20 seconds of night city to mimic a reference video. The agent asked eight short questions, then did the rest: flash cuts on the song's camera-shutter clicks, a split-flap title, a cut on every bar and a cozy film grade. [Full video with sound](docs/demo/japan-trip.webm) (WebM, 9 MB).

## What it adds to HyperFrames

- **A guided start:** ask for a video and the agent first asks eight short questions (purpose, platform, length, feel, a video to mimic, footage, music, text), then sets up the project (`skill create-video`).
- **Finding clips:** search YouTube, find a clip by a quoted line in its captions, scan a clip as a time-labelled contact sheet, and turn GIFs into seekable sprite strips (`skill source`).
- **Phone clips made edit-ready:** iPhone HDR footage is tone-mapped to SDR and turned into H.264 MP4s with a keyframe every second; location metadata is removed (`skill compress`).
- **A film look:** named grades as FFmpeg presets, with a before/after preview. `cozy-night` gives warm cream highlights, teal-black shadows, glow and grain (`skill grade`).
- **Beat-cut montages:** write a cut list against the song's beats (`b6` = beat 6) and get every cut on the right frame, plus music and a split-flap title (`skill montage`).
- **Preview, don't render:** the live preview plays every change in your browser as soon as it's saved, and `skill draft` makes a low-res MP4 in about 5 seconds. The full render runs once, after you approve, and its review re-checks only what changed (`skill draft`, `skill finish`).
- **Copy a video you like:** `skill reference` breaks a reference video down in seconds: the real cuts, its song's beats and bars, and clicks like camera shutters to put flash cuts on.
- **A guarded finish:** check, frames, review sheets, render and deliver in order. Rendering needs a fresh review receipt (`skill finish`).
- **Tidy wrap-up:** once you approve the video, everything is packed into `archive/<project>/`: the final video, MP4 and WebM copies under 10 MB for the web, a looping preview for a README, zipped source and work files, and a lessons file (`skill wrap`).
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
