# Reusable assets

- runtime/gsap.min.js: GSAP 3.15.0 copied from the pinned HyperFrames distribution. Preserve its embedded copyright/license header: https://gsap.com/standard-license/.
- fonts/Inter-700.woff2: Inter bold copied from HyperFrames' bundled font assets. Font project: https://github.com/rsms/inter.
- styles/editorial-flash-overlay.html: adapted HyperFrames registry item; original source is styles/editorial-flash-overlay.original.html. HyperFrames is Apache-2.0.
- styles/flap-title.html: a word whose letters flip forward through the alphabet like a split-flap board and lock left to right. Adapted from the HyperFrames split-flap-board block (Apache-2.0). Set text, color, size and timing per mount with `data-variable-values`; needs fonts/ArchivoBlack-400.woff2 in the project.
- looks/<name>.txt: one-line FFmpeg filter graphs for `skill grade`. cozy-night: warm cream highlights, teal-black shadows, glow, grain, vignette.
- styles/meme-captions.css and caption-pop.html: local presets. Copy CSS into project assets alongside fonts/Inter-700.woff2.
- sfx/test-impact.wav and music/test-bed.wav: synthesized locally with FFmpeg for the setup test.

Add reusable memes, music, sounds and font files/licenses to the matching folders. Document downloaded media sources/licenses here. Copy selected assets into each project before editing.
- styles/sports-recap.css + fonts/LeagueGothic-400, Oswald-700, ArchivoBlack-400, Inter-900 (.woff2): sports-recap kit (HUD, scoreline, tape captions, rubber stamps, panel frames, root video panels). Fonts are SIL OFL 1.1, extracted from the pinned HyperFrames 0.10.46 embedded font table (League Gothic: The League of Moveable Type; Oswald: Vernon Adams; Archivo Black: Omnibus-Type; Inter: Rasmus Andersson). Install with `./edit skill scene-kit init <project>`.
