# Shared assets

Copied into projects, because renders load nothing from the internet. Assets used by a single skill live in that skill's folder (`skills/grade/looks`, `skills/montage/flap-title.html`, `skills/scene-kit`).

- gsap.min.js: GSAP 3.15.0 from the pinned HyperFrames distribution; every project loads it. Keep its license header (https://gsap.com/standard-license).
- meme-captions.css: caption styles copied into every new project.
- fonts/: Inter (700, 900), Archivo Black, League Gothic and Oswald (.woff2), SIL OFL 1.1, from the pinned HyperFrames 0.10.46 font table; copyright lines in fonts/OFL.txt. New projects get Inter 700; montage adds Archivo Black; scene-kit adds the rest.

Put downloaded music, SFX or memes in a project's assets, not here, and record their source and license in its plan.md.
