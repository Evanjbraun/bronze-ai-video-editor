// skill grade <dir|file>... --to <dir> [--look cozy-night] [--force]   -> graded H.264 copies
// skill grade <dir|file>... --preview [--look cozy-night] [--at 1.5]  -> one before/after sheet, nothing encoded
// Looks are FFmpeg filter graphs in skills/grade/looks/<name>.txt (one line).
import fs from 'node:fs';
import path from 'node:path';
import { flags, run, die, round, probe, FFMPEG, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['force', 'preview']);
const looks = fs.readdirSync(path.join(ROOT, 'skills', 'grade', 'looks')).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4));
if (!pos.length || (!opt.preview && typeof opt.to !== 'string')) die(`Usage: skill grade <dir|file>... --to <dir> | --preview [--look ${looks.join('|')}] [--at 1.5] [--force]`);
const lookName = typeof opt.look === 'string' ? opt.look : 'cozy-night';
if (!looks.includes(lookName)) die(`No look "${lookName}". Looks: ${looks.join(', ')}`);
// Looks run in RGB: on YUV, blend/screen would mix the chroma planes and tint everything magenta.
const LOOK = `format=gbrp,${fs.readFileSync(path.join(ROOT, 'skills', 'grade', 'looks', `${lookName}.txt`), 'utf8').trim()}`;
const files = pos.flatMap(p => {
  if (!fs.existsSync(p)) die(`Not found: ${p}`);
  return fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter(f => /\.(mp4|mov|m4v|mkv|webm)$/i.test(f)).sort().map(f => path.join(p, f)) : [p];
}).map(f => path.resolve(f));
if (!files.length) die('No videos found.');

if (opt.preview) {
  // Before over after, one column per clip, at --at seconds (or mid-clip when shorter). Each frame sits in
  // the same 360x640 box, so portrait and landscape clips share a sheet.
  const FIT = 'scale=360:640:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=360:640:(ow-iw)/2:(oh-ih)/2';
  const dir = path.join(ROOT, '.tmp', 'grade'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const cols = files.slice(0, 8).map((f, i) => {
    const at = Math.min(+(opt.at || 1.5), probe(f).duration / 2), out = path.join(dir, `col-${i}.png`);
    const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', at, '-i', f, '-frames:v', '1', '-filter_complex',
      `[0:v]split[a][b];[a]${FIT}[a2];[b]scale=1080:-2,${LOOK},${FIT}[g];[a2][g]vstack`, out]);
    if (r.status) die(`Preview failed on ${path.basename(f)}:\n${r.stderr.trim()}`);
    return out;
  });
  fs.writeFileSync(path.join(dir, 'inputs.json'), JSON.stringify(files, null, 2));
  const sheet = path.join(dir, `preview-${lookName}.png`);
  const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...cols.flatMap(c => ['-i', c]), '-filter_complex',
    cols.length > 1 ? `${cols.map((_, i) => `[${i}]`).join('')}hstack=${cols.length}` : 'null', sheet]);
  if (r.status) die(r.stderr.trim());
  console.log(`Before (top) and after (bottom), ${lookName}: ${sheet}${files.length > 8 ? ' (first 8 clips)' : ''}`);
  process.exit(0);
}

const out = path.resolve(opt.to);
if (files.some(f => path.dirname(f).toLowerCase() === out.toLowerCase())) die('--to must be a different folder from the clips.');
fs.mkdirSync(out, { recursive: true });
let failed = 0;
for (const [i, f] of files.entries()) {
  const dest = path.join(out, `${path.parse(f).name}.mp4`), tag = `[${i + 1}/${files.length}] ${path.basename(f)}`;
  if (fs.existsSync(dest) && !opt.force) { console.log(`${tag}: already graded, skipped`); continue; }
  const t0 = Date.now(), part = `${dest}.part`;
  const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-filter_complex', `[0:v]${LOOK},format=yuv420p[v]`,
    '-map', '[v]', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-g', '30', '-keyint_min', '30',
    '-c:a', 'copy', '-movflags', '+faststart', '-f', 'mp4', part]);
  if (r.status) { fs.rmSync(part, { force: true }); failed++; console.log(`${tag}: FAILED\n${r.stderr.trim().split('\n').slice(-3).join('\n')}`); continue; }
  fs.renameSync(part, dest);
  console.log(`${tag}: ${lookName} (${round((Date.now() - t0) / 1000, 1)} s)`);
}
console.log(`Done: ${files.length - failed} graded, ${failed} failed -> ${out}`);
if (failed) process.exit(1);
