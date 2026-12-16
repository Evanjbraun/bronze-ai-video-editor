// skill intake <dir|file>... [--out dir] [--frames 6]
// One pass over all media: probe, loudness, speech/activity windows, ONE combined contact sheet.
import fs from 'node:fs';
import path from 'node:path';
import { flags, probe, loudness, series, ffOk, drawtext, stack, die, ROOT, round } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
if (!pos.length) die('Usage: skill intake <dir|file>... [--out dir] [--frames 6]');
const EXT = /\.(mp4|mov|mkv|webm|m4v|wav|mp3|m4a|aac|flac|ogg)$/i;
const files = pos.flatMap(p => fs.statSync(p).isDirectory()
  ? fs.readdirSync(p).filter(f => EXT.test(f)).sort().map(f => path.join(p, f)) : [p]);
const out = path.resolve(opt.out || path.join(ROOT, '.tmp', 'intake'));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const N = +(opt.frames || 6);

const items = [], rows = [];
for (const f of files) {
  const p = probe(f), name = path.basename(f), it = { name, file: f, ...p };
  if (p.audio) {
    Object.assign(it, loudness(f));
    if (p.duration <= 20) { // speech/activity windows: 100 ms RMS above (p90 - 12 dB), gaps < 0.25 s merged
      const s = series(f, { win: 0.1 }), sorted = s.map(x => x.v).sort((a, b) => a - b);
      const th = Math.max(-40, (sorted[Math.floor(sorted.length * 0.9)] ?? -120) - 12);
      const win = []; let cur = null;
      for (const x of s) if (x.v >= th) {
        if (cur && x.t - cur[1] <= 0.25 + 1e-6) cur[1] = round(x.t + 0.1);
        else { cur = [x.t, round(x.t + 0.1)]; win.push(cur); }
      }
      it.active = win.filter(w => w[1] - w[0] >= 0.15).map(([a, b]) => [round(a), Math.min(round(b), p.duration)]);
      it.activeThresholdDb = round(th, 1);
    }
  }
  if (p.vcodec && p.duration > 0) {
    const row = path.join(out, `row-${String(rows.length).padStart(3, '0')}.png`);
    ffOk(['-i', f, '-vf', [
      `fps=${N}/${p.duration}`, 'scale=240:136:force_original_aspect_ratio=decrease', 'pad=240:136:(ow-iw)/2:(oh-ih)/2:black',
      drawtext('%{pts\\:hms}', { raw: true, size: 15, y: 116 }), `tile=${N}x1:padding=2`, 'pad=iw:ih+28:0:28:black',
      drawtext(`${name}  ${p.duration}s  ${p.width}x${p.height}`, { size: 19, color: 'white', y: 4 }),
    ].join(','), '-frames:v', 1, row]);
    rows.push(row);
  }
  items.push(it);
}
const sheets = [];
for (let i = 0; i < rows.length; i += 8) sheets.push(stack(rows.slice(i, i + 8), path.join(out, `sheet-${sheets.length + 1}.png`)));
rows.forEach(r => fs.rmSync(r, { force: true }));

const fmtWin = w => (w || []).map(([a, b]) => `${a}-${b}`).join(' ');
const md = ['| file | dur | video | audio | LUFS | TP | active windows (s) |', '| --- | ---: | --- | --- | ---: | ---: | --- |',
  ...items.map(i => `| ${i.name} | ${i.duration} | ${i.vcodec ? `${i.width}x${i.height}@${i.fps}` : '-'} | ${i.audio ?? '-'} | ${i.I ?? '-'} | ${i.TP ?? '-'} | ${i.duration > 20 ? 'long: use music-map' : fmtWin(i.active)} |`)].join('\n');
fs.writeFileSync(path.join(out, 'intake.json'), JSON.stringify({ items }, null, 2));
fs.writeFileSync(path.join(out, 'intake.md'), md + '\n');
console.log(md);
console.log(`\n${items.length} files. Open the contact sheet(s): ${sheets.join(', ') || 'none (audio only)'}\nData: ${path.join(out, 'intake.json')}`);
