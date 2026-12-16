// skill reference <video> [--project <p>] [--out dir] [--hits 0-2]
// Break down a reference video in one pass: format, screen-recording junk (a frozen or black lead-in, a loop),
// every cut in the real content, a labelled frame grid, and its song (one loop) mapped with music-map.
// With --project, the song goes to assets/music/reference-song.wav and the map to music-map.json, ready for montage.
import fs from 'node:fs';
import path from 'node:path';
import { flags, run, die, round, probe, ff, FFMPEG, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
const src = pos[0];
if (!src || !fs.existsSync(src)) die('Usage: skill reference <video> [--project p] [--out dir] [--hits 0-2]');
const p = probe(src), D = p.duration, t0 = Date.now();
const proj = typeof opt.project === 'string' ? path.join(ROOT, 'projects', opt.project) : null;
if (proj && !fs.existsSync(proj)) die(`No project: ${opt.project}`);
const out = path.resolve(opt.out || path.join(ROOT, '.tmp', 'reference', path.parse(src).name));
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const grab = (re, text) => [...text.matchAll(re)].map(m => +m[1]);

// 1. Recording junk: frozen and black stretches, and silence at the start.
const vf = ff(['-i', src, '-an', '-vf', 'freezedetect=n=0.003:d=0.5,blackdetect=d=0.2:pix_th=0.1', '-f', 'null', '-']).stderr;
const freezes = grab(/freeze_start: ([\d.]+)/g, vf).map((s, i) => [round(s, 3), round(grab(/freeze_end: ([\d.]+)/g, vf)[i] ?? D, 3)]);
const blacks = grab(/black_start:([\d.]+)/g, vf).map((s, i) => [round(s, 3), round(grab(/black_end:([\d.]+)/g, vf)[i] ?? D, 3)]);
let lead = 0, period = null;
if (p.audio) {
  const sil = ff(['-i', src, '-vn', '-af', 'silencedetect=n=-45dB:d=0.2', '-f', 'null', '-']).stderr;
  const s0 = grab(/silence_start: ([\d.]+)/g, sil), e0 = grab(/silence_end: ([\d.]+)/g, sil);
  if (s0.length && s0[0] < 0.5 && e0[0]) lead = e0[0];
  // 2. A loop: the first second of sound reappears later (a recording that kept playing).
  const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { encoding: 'buffer' });
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4)), SR = 8000;
  const a = x.subarray(Math.round(lead * SR), Math.round((lead + 1) * SR)), na = Math.hypot(...a);
  let best = [0, 0];
  for (let i = Math.round((lead + 4) * SR); i + a.length < x.length; i += 8) {
    let d = 0, nb = 0; for (let j = 0; j < a.length; j += 2) { d += a[j] * x[i + j]; nb += x[i + j] ** 2; }
    const c = (2 * d) / (na * Math.sqrt(2 * nb) + 1e-9); if (c > best[0]) best = [c, i];
  }
  if (best[0] > 0.9) {   // refine to one sample
    let fine = best; for (let i = best[1] - 8; i <= best[1] + 8; i++) { let d = 0, nb = 0; for (let j = 0; j < a.length; j++) { d += a[j] * x[i + j]; nb += x[i + j] ** 2; } const c = d / (na * Math.sqrt(nb) + 1e-9); if (c > fine[0]) fine = [c, i]; }
    period = round(fine[1] / SR - lead, 3);
  }
}
if (!p.audio) { const f = freezes.find(([s]) => s < 0.7); if (f) lead = f[1]; }
const span = [round(lead, 3), round(period ? lead + period : D, 3)], len = round(span[1] - span[0], 3);

// 3. Cuts inside the real content, in content time (0 = first frame after the junk).
const sc = ff(['-ss', span[0], '-t', len, '-i', src, '-an', '-vf', "select='gt(scene,0.25)',showinfo", '-f', 'null', '-']).stderr;
const cuts = grab(/pts_time:([\d.]+)/g, sc).map(t => round(t, 3)).filter((t, i, all) => !i || t - all[i - 1] > 0.05);
const gaps = cuts.slice(1).map((t, i) => t - cuts[i]).filter(g => g > 0.3).sort((m, n) => m - n), median = gaps.length ? round(gaps[gaps.length >> 1], 3) : null;

// 4. Frame grid, two frames a second, labelled in content time.
const font = ['C:/Windows/Fonts/arialbd.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'].find(f => fs.existsSync(f));
const label = `drawtext=${font ? `fontfile='${font.replace(':', '\\:')}':` : ''}text='%{pts\\:hms}':x=6:y=6:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.6`;
const cols = p.width >= p.height ? 6 : 8;
run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', span[0], '-t', len, '-i', src, '-vf', `fps=2,scale=${p.width >= p.height ? 360 : 200}:-2,${label},tile=${cols}x6`, '-fps_mode', 'vfr', path.join(out, 'grid-%d.png')]);
const grids = fs.readdirSync(out).filter(f => /^grid-\d+\.png$/.test(f)).sort((m, n) => parseInt(m.slice(5)) - parseInt(n.slice(5))).map(f => path.join(out, f));

// 5. The song, cut to one loop, mapped (beats, bars from the drop, clicks).
let map = '';
if (p.audio) {
  const song = proj ? path.join(proj, 'assets', 'music', 'reference-song.wav') : path.join(out, 'song.wav');
  fs.mkdirSync(path.dirname(song), { recursive: true });
  run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', span[0], '-t', len, '-i', src, '-vn', '-c:a', 'pcm_s16le', '-ar', '48000', song]);
  const json = proj ? path.join(proj, 'music-map.json') : path.join(out, 'music-map.json');
  const mm = run(process.execPath, [path.join(ROOT, 'skills', 'music-map', 'run.mjs'), song, '--json', json, '--hits', opt.hits || '0-2'], { cwd: ROOT });
  map = `${mm.stdout}${mm.stderr}`.trim();
  if (mm.status) map = `music-map failed:\n${map}`;
  map = `Song: ${song}\nMap: ${json}\n${map}`;
}

const lines = [
  `# Reference: ${path.basename(src)}`, '',
  `- Format: ${p.width}x${p.height} (${round(p.width / p.height, 2)}:1), ${p.fps} fps, ${D} s, audio ${p.audio || 'none'}.`,
  `- Real content: ${span[0]}-${span[1]} s of the file (${len} s)${lead ? `; ${span[0]} s of lead-in` : ''}${period ? `; it loops every ${period} s (the audio repeats), so it is a recording` : ''}.`,
  `- Frozen stretches: ${freezes.map(([s, e]) => `${s}-${e}`).join(', ') || 'none'}. Black: ${blacks.map(([s, e]) => `${s}-${e}`).join(', ') || 'none'}.`,
  `- Cuts (content time, s): ${cuts.join(', ') || 'none found'}.`,
  `- Typical shot: ${median ?? '?'} s. Cuts closer than 0.3 s are flash cuts.`,
  `- Frame grids (2 per second): ${grids.map(g => path.basename(g)).join(', ')}.`, '',
  '## Music', '', '```', map || 'No audio.', '```', '',
  'Cut times from a screen recording drift: sync to the song (beats, bars, hits above), not to these cuts.', '',
];
fs.writeFileSync(path.join(out, 'reference.md'), lines.join('\n'));
if (proj) fs.copyFileSync(path.join(out, 'reference.md'), path.join(proj, 'reference.md'));
console.log(lines.slice(2, 8).join('\n'));
console.log(`\n${map}\n\nOpen the grids: ${grids.join(', ')}\nReport: ${path.join(proj || out, 'reference.md')} (${round((Date.now() - t0) / 1000, 1)} s)`);
