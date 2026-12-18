// skill montage <project> --cuts cuts.csv --dur 20.32 [--from <graded dir>] [--beats music-map.json] [--music file.wav] [--gain 2.5]
//   [--title "TEXT" --title-at b3 --title-until b6 --title-y 45 --title-size 200] [--fade-out b34]
// Writes a beat-cut montage into index.html: one muted video per cut, a music bed and an optional flap title.
// cuts.csv lines: at,clip,in,move   (at = seconds, f<frame> or b<beat index>; move = push|pull|punch|none). A cut runs to the next one.
import fs from 'node:fs';
import path from 'node:path';
import { flags, die, probe, projectDir, round, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
const name = pos[0];
if (!name || typeof opt.cuts !== 'string' || !(+opt.dur > 0)) die('Usage: skill montage <project> --cuts cuts.csv --dur <s> [--from dir] [--beats map.json] [--music wav] [--gain 2.5] [--title TEXT --title-at t --title-until t]');
const dir = projectDir(name), DUR = +opt.dur, FPS = 30;
const [W, H] = [1080, 1920];
const beats = opt.beats ? JSON.parse(fs.readFileSync(path.resolve(dir, opt.beats), 'utf8')).beats : null;

// A hit lands on frame round(t*30); the clip switches 17 ms before it so that frame already shows it.
function when(v) {
  v = String(v).trim();
  if (/^b\d+$/.test(v)) { if (!beats) die(`${v} needs --beats`); const b = beats[+v.slice(1)]; if (b == null) die(`No beat ${v}`); return Math.max(0, Math.round(b * FPS) / FPS - 0.017); }
  if (/^f\d+$/.test(v)) return Math.max(0, +v.slice(1) / FPS - 0.017);
  if (!Number.isFinite(+v)) die(`Bad time: ${v}`);
  return +v;
}
const r3 = x => round(x, 3);

const rows = fs.readFileSync(path.resolve(dir, opt.cuts), 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
const cuts = rows.map((l, i) => {
  const [at, clip, inPt = '0', move = 'push'] = l.split(',').map(s => s.trim());
  if (!clip) die(`Line ${i + 1}: need at,clip`);
  if (!['push', 'pull', 'punch', 'none'].includes(move)) die(`Line ${i + 1}: move must be push|pull|punch|none`);
  return { at: r3(when(at)), label: at, clip: clip.replace(/\.mp4$/i, ''), in: inPt, move };
});
cuts.forEach((c, i) => {
  if (i && c.at <= cuts[i - 1].at) die(`Cut ${i + 1} (${c.label}) does not come after cut ${i}.`);
  c.dur = r3((i + 1 < cuts.length ? cuts[i + 1].at : DUR) - c.at);
  if (c.dur <= 0) die(`Cut ${i + 1} (${c.label}) starts at or after --dur ${DUR}.`);
});
if (cuts[0].at !== 0) die('The first cut must start at 0.');

// `*` as the clip: a random clip, never the same as its neighbours or as another `*` in the same run of
// flash cuts. `*` as the in-point: a random spot that fits. Seeded, so a re-run gives the same edit.
const pathOf = clip => [path.join(dir, 'assets', 'clips', `${clip}.mp4`), opt.from && path.resolve(opt.from, `${clip}.mp4`)].find(p => p && fs.existsSync(p));
let seed = [...String(opt.seed ?? name)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
if (cuts.some(c => c.clip === '*' || c.in === '*')) {
  const poolDir = opt.from ? path.resolve(opt.from) : path.join(dir, 'assets', 'clips');
  const pool = fs.readdirSync(poolDir).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4));
  cuts.forEach((c, i) => {
    if (c.clip !== '*') return;
    const run = new Set(); for (let j = i - 1; j >= 0 && rows[j].split(',')[1].trim() === '*'; j--) run.add(cuts[j].clip);
    const avoid = new Set([...run, cuts[i - 1]?.clip, cuts[i + 1]?.clip].filter(Boolean));
    const options = pool.filter(p => !avoid.has(p));
    if (!options.length) die(`No clip left for the random cut at ${c.label}.`);
    c.clip = options[Math.floor(rand() * options.length)];
  });
  for (const c of cuts) if (c.in === '*') { const len = probe(pathOf(c.clip)).duration; c.in = r3(Math.min(len - c.dur - 0.1, 0.3 + rand() * Math.max(0, len - c.dur - 0.4))); }
}
for (const c of cuts) { c.in = +c.in; if (!Number.isFinite(c.in) || c.in < 0) die(`Bad in-point for ${c.clip} at ${c.label}.`); }

// Copy each clip into assets/clips once, and check the in-point leaves enough footage.
const clipsDir = path.join(dir, 'assets', 'clips'); fs.mkdirSync(clipsDir, { recursive: true });
const lengths = {};
for (const c of cuts) {
  const dest = path.join(clipsDir, `${c.clip}.mp4`);
  const src = opt.from && path.resolve(opt.from, `${c.clip}.mp4`);   // --from is relative to the repo root
  const have = fs.existsSync(dest), fresh = src && fs.existsSync(src);
  if (!have && !fresh) die(`Missing clip ${c.clip}.mp4 in assets/clips${opt.from ? ` or ${opt.from}` : ' (pass --from)'}.`);
  if (fresh && (!have || fs.statSync(src).mtimeMs > fs.statSync(dest).mtimeMs)) { // re-graded since: take the new one
    if (have) console.log(`Updated ${c.clip}.mp4 from ${opt.from}`);
    fs.copyFileSync(src, dest);
  }
  lengths[c.clip] ??= probe(dest).duration;
  if (c.in + c.dur > lengths[c.clip] + 0.01) die(`${c.clip}: in ${c.in} + ${c.dur} s runs past its ${lengths[c.clip]} s.`);
}

const videos = cuts.map((c, i) => `    <div id="cam-${i + 1}" class="cam"><video id="shot-${i + 1}" class="clip shot" src="assets/clips/${c.clip}.mp4" data-start="${r3(c.at)}" data-duration="${c.dur}" data-media-start="${c.in}" data-track-index="1" muted playsinline></video></div>`);
const moves = cuts.map((c, i) => {
  const sel = `'#cam-${i + 1}'`, at = r3(c.at);
  if (c.move === 'push') return `    tl.fromTo(${sel}, { scale: 1 }, { scale: 1.06, duration: ${c.dur}, ease: 'none', ...NI }, ${at});`;
  if (c.move === 'pull') return `    tl.fromTo(${sel}, { scale: 1.06 }, { scale: 1, duration: ${c.dur}, ease: 'none', ...NI }, ${at});`;
  if (c.move === 'punch') return `    tl.fromTo(${sel}, { scale: 1.1 }, { scale: 1, duration: ${Math.min(0.3, c.dur)}, ease: 'power3.out', ...NI }, ${at});`;
  return null;
}).filter(Boolean);

// Fade to black: a black layer rises from --fade-out to the last frame, and the music fades with it.
const fadeAt = opt['fade-out'] != null ? r3(when(opt['fade-out'])) : null;
if (fadeAt != null && !(fadeAt > 0 && fadeAt < DUR)) die('--fade-out must fall inside the video.');
const fadeLen = fadeAt != null ? r3(DUR - fadeAt) : 0;
const fade = fadeAt != null ? `    <div id="fade" class="clip" data-start="${fadeAt}" data-duration="${fadeLen}" data-track-index="4" data-layout-ignore><div id="fade-black" style="position:absolute;inset:0;background:#000;opacity:0"></div></div>` : '';
if (fadeAt != null) moves.push(`    tl.fromTo('#fade-black', { opacity: 0 }, { opacity: 1, duration: ${r3(fadeLen - 1 / FPS)}, ease: 'power1.in', ...NI }, ${fadeAt});`);
let music = '';
if (opt.music) {
  const rel = path.relative(dir, path.resolve(dir, opt.music)).replace(/\\/g, '/');
  if (!fs.existsSync(path.join(dir, rel))) die(`No music file: ${rel}`);
  music = `    <audio id="music" data-timeline-role="music" src="${rel}" data-start="0" data-duration="${DUR}" data-media-start="0" data-track-index="5" data-volume="${+opt.gain || 1}"${fadeLen ? ` data-fade-out="${fadeLen}"` : ''}></audio>`;
}

let title = '';
if (opt.title) {
  const t0 = when(opt['title-at'] ?? 0), t1 = opt['title-until'] ? when(opt['title-until']) : Math.min(DUR, t0 + 2);
  if (!(t1 > t0) || t0 >= DUR) die('The title must start inside the video and end after it starts (--title-at, --title-until).');
  for (const [from, to] of [['skills/montage/flap-title.html', 'compositions/flap-title.html'], ['library/fonts/ArchivoBlack-400.woff2', 'assets/fonts/ArchivoBlack-400.woff2']]) {
    fs.mkdirSync(path.dirname(path.join(dir, to)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, from), path.join(dir, to));
  }
  const block = path.join(dir, 'compositions/flap-title.html');
  fs.writeFileSync(block, fs.readFileSync(block, 'utf8').replace(/data-duration="[\d.]+" data-width="\d+" data-height="\d+"/, `data-duration="${r3(t1 - t0)}" data-width="${W}" data-height="${H}"`));
  // In a single-quoted attribute: an apostrophe would end it ("LET'S GO") and & would start an entity.
  const vars = JSON.stringify({ text: String(opt.title), y: +(opt['title-y'] ?? 45), size: +(opt['title-size'] ?? 200) }).replace(/'/g, '\\u0027').replace(/&/g, '\\u0026');
  title = `    <div id="title" class="clip" data-composition-id="flap-title" data-composition-src="compositions/flap-title.html" data-start="${r3(t0)}" data-duration="${r3(t1 - t0)}" data-width="${W}" data-height="${H}" data-track-index="3" data-track-kind="graphics" data-variable-values='${vars}'></div>`;
}

fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html>
<html lang="en" data-resolution="portrait">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=${W}, height=${H}">
  <script src="assets/gsap.min.js"></script>
  <style>
    html,body { margin:0; width:${W}px; height:${H}px; overflow:hidden; background:#000; }
    #root { position:relative; width:${W}px; height:${H}px; overflow:hidden; background:#000; }
    .cam { position:absolute; inset:0; overflow:hidden; transform-origin:50% 50%; }
    .shot { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
    <!-- @videos: written by skill montage from ${opt.cuts} -->
${videos.join('\n')}
    <!-- @overlays -->
${title}
${fade}
    <!-- @music -->
${music}
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const NI = { immediateRender: false };
    tl.to({}, { duration: ${DUR} }, 0);
${moves.join('\n')}
    window.__timelines = window.__timelines || {};
    window.__timelines.main = tl;
  </script>
</body>
</html>
`);
for (const f of ['compositions/opening.html']) fs.rmSync(path.join(dir, f), { force: true });

console.log(`${cuts.length} cuts, ${DUR} s -> projects/${name}/index.html${title ? ' (with title)' : ''}${music ? ' (with music)' : ''}${fadeAt != null ? ` (fade to black from ${fadeAt} s)` : ''}`);
console.log('| time range | source clip | what happens | caption text | sfx | effect |\n| --- | --- | --- | --- | --- | --- |');
for (const c of cuts) console.log(`| ${r3(c.at)}-${r3(c.at + c.dur)} | ${c.clip} @${c.in} | cut on ${c.label} | none | none | ${c.move} |`);
