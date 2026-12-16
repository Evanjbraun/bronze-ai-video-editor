// skill review-pack <project> [--out dir]
// After `frames` (+ optional `hf <p> snapshot --review --output frames/review`, and after `render`):
// packs every still into the FEWEST images to open: required pairs, all-stills sheets, seam stacks, MP4-vs-snapshot grid.
import fs from 'node:fs';
import path from 'node:path';
import { flags, projectDir, ffOk, drawtext, stack, tile, die, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
const dir = projectDir(pos[0]), frames = path.join(dir, 'frames');
// --zoom X:Y:W:H --times "a,b,c": one sheet of the same region across stills (iterate an overlay without full frames).
if (opt.zoom) {
  const [x, y, w, h] = String(opt.zoom).split(/[:,]/).map(Number), times = String(opt.times || '').split(',').filter(Boolean);
  if (![x, y, w, h].every(Number.isFinite) || !times.length) die('Usage: review-pack <p> --zoom X:Y:W:H --times "a,b,c" (stills from `frames`)');
  const zdir = path.join(ROOT, '.tmp', 'review-pack', `${pos[0]}-zoom`); fs.rmSync(zdir, { recursive: true, force: true }); fs.mkdirSync(zdir, { recursive: true });
  const items = times.map((t, i) => {
    const src = path.join(frames, `at-${+t}s.png`); if (!fs.existsSync(src)) die(`Missing ${src}: run frames with that time first.`);
    const o = path.join(zdir, `_z${i}.png`); ffOk(['-i', src, '-vf', `crop=${w}:${h}:${x}:${y}`, o]); return { file: o, label: `${+t}s` };
  });
  const cw = Math.min(540, w), sheets = tile(items, path.join(zdir, 'zoom'), { cols: 2, rows: Math.ceil(items.length / 2), w: cw, h: Math.round(cw * h / w / 2) * 2 });
  items.forEach(it => fs.rmSync(it.file));
  console.log(`Open: ${sheets.join(', ')}`); process.exit(0);
}
const cap = path.join(frames, 'capture.json');
if (!fs.existsSync(cap)) die('Run `./edit frames <project> "<extra times>"` first.');
const c = JSON.parse(fs.readFileSync(cap, 'utf8'));
const out = path.resolve(opt.out || path.join(ROOT, '.tmp', 'review-pack', pos[0]));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const stills = c.report.frames.filter(f => fs.existsSync(f.path)).sort((a, b) => a.time - b.time);
const near = (list, t) => list.find(f => Math.abs(f.time - t) < 0.002);
const fmt = t => +(+t).toFixed(3);
const open = [];

// 1. Required frames (first, punchlines, last) as full-resolution pairs.
const req = c.requiredTimes.map(t => near(stills, t)).filter(Boolean);
for (let i = 0; i < req.length; i += 2) {
  const pair = req.slice(i, i + 2).map((f, j) => {
    const o = path.join(out, `_r${i + j}.png`);
    ffOk(['-i', f.path, '-vf', drawtext(`${fmt(f.time)}s REQUIRED`, { size: 44 }), o]); return o;
  });
  open.push(stack(pair, path.join(out, `req-${String(i / 2 + 1).padStart(2, '0')}.png`), 'h'));
  pair.forEach(p => fs.rmSync(p));
}
// 2. Every still, time-ordered, 6x4 per sheet.
open.push(...tile(stills.map(f => ({ file: f.path, label: `${fmt(f.time)}s` })), path.join(out, 'all')));
// 3. Seam strips from snapshot --review, stacked 7 per image.
const rv = path.join(frames, 'review');
const seams = fs.existsSync(rv) ? fs.readdirSync(rv).filter(f => /^review-seam-\d+\.jpg$/.test(f)).sort().map(f => path.join(rv, f)) : [];
for (let i = 0; i < seams.length; i += 7) {
  const scaled = seams.slice(i, i + 7).map((s, j) => { const o = path.join(out, `_s${j}.png`); ffOk(['-i', s, '-vf', 'scale=1400:-2', o]); return o; });
  open.push(stack(scaled, path.join(out, `seams-${i / 7 + 1}.png`))); scaled.forEach(p => fs.rmSync(p));
}
const phone = fs.existsSync(rv) ? fs.readdirSync(rv).filter(f => /^review-phone-\d+\.jpg$/.test(f)).sort().map(f => path.join(rv, f)) : [];
open.push(...phone);
// 4. Decoded MP4 stills (written by `render`) beside the matching snapshot.
const rd = path.join(frames, 'rendered');
if (fs.existsSync(rd)) {
  const items = [];
  // Only stills decoded from the current MP4: a re-render leaves the previous render's stills behind.
  const mp4 = path.join(ROOT, 'out', `${pos[0]}.mp4`);
  const since = fs.existsSync(mp4) ? fs.statSync(mp4).mtimeMs - 5000 : 0;
  for (const f of fs.readdirSync(rd).filter(n => /^at-[\d.]+s\.png$/.test(n))) {
    if (fs.statSync(path.join(rd, f)).mtimeMs < since) continue;
    const t = +f.match(/at-([\d.]+)s/)[1], snap = near(stills, t); if (!snap) continue;
    const o = path.join(out, `_c-${t}.png`);
    ffOk(['-i', snap.path, '-i', path.join(rd, f), '-filter_complex',
      `[0]scale=270:480,${drawtext(`snap ${fmt(t)}`, { size: 20 })}[a];[1]scale=270:480,${drawtext(`MP4 ${fmt(t)}`, { size: 20, color: 'cyan' })}[b];[a][b]hstack`, o]);
    items.push({ t, o });
  }
  if (items.length) {
    items.sort((a, b) => a.t - b.t);
    const tmp = fs.mkdtempSync(path.join(out, 'cmp'));
    items.forEach((it, i) => fs.renameSync(it.o, path.join(tmp, `${String(i + 1).padStart(4, '0')}.png`)));
    ffOk(['-framerate', 1, '-i', path.join(tmp, '%04d.png'), '-vf', 'tile=4x4:padding=6:color=gray', path.join(out, 'compare-%d.png')]);
    fs.rmSync(tmp, { recursive: true, force: true });
    for (let i = 1; fs.existsSync(path.join(out, `compare-${i}.png`)); i++) open.push(path.join(out, `compare-${i}.png`));
  }
}
console.log(`${stills.length} stills (${req.length} required). Open these ${open.length} images, then run reviewed:`);
open.forEach(p => console.log(`  ${p}`));
