// skill music-map <audio> [--fps 30] [--json out.json]
// Sections (>=5 LU energy changes), frame-accurate onsets (20 ms RMS), drop, beat grid, per-section gain hints.
import fs from 'node:fs';
import { flags, probe, loudness, series, bucket, hf, jsonFrom, die, round, run, FFMPEG } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
const file = pos[0]; if (!file || !fs.existsSync(file)) die('Usage: skill music-map <audio> [--fps 30] [--json out.json] [--hits 0-1.5]');
const fps = +(opt.fps || 30), p = probe(file);
const M = bucket(series(file, { kind: 'M' }), 0.5);
const avg = (a, b) => { const xs = M.filter(x => x.t >= a && x.t < b && x.v > -70).map(x => x.v); return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : -70; };

// Coarse change points: mean of next 2 s vs previous 2 s differs by >= 5 LU; cluster within 2.5 s.
const changes = [];
for (const x of M) {
  if (x.t < 1 || x.t > p.duration - 1) continue;
  const d = avg(x.t, x.t + 2) - avg(x.t - 2, x.t);
  if (Math.abs(d) < 5) continue;
  const last = changes.at(-1);
  if (last && x.t - last.t0 < 2.5) { if (Math.abs(d) > Math.abs(last.d)) Object.assign(last, { t: x.t, d }); }
  else changes.push({ t0: x.t, t: x.t, d });
}
// Refine each to a 20 ms onset: first window 6 dB past the median of the preceding second.
for (const c of changes) {
  const s = series(file, { win: 0.02, ss: Math.max(0, c.t - 1.6), t: 2.4 });
  const pre = s.filter(x => x.t < c.t - 0.6).map(x => x.v).sort((a, b) => a - b), base = pre[Math.floor(pre.length / 2)] ?? -60;
  const hit = s.find(x => x.t >= c.t - 1.0 && (c.d > 0 ? x.v >= base + 6 : x.v <= base - 6));
  c.onset = round(hit ? hit.t : c.t, 2); c.frame = Math.round(c.onset * fps); c.d = round(c.d, 1);
}
changes.splice(0, changes.length, ...changes.filter(c => c.onset >= 1.5)); // ignore the track's own fade-in
const beatsRaw = hf(['beats', file, '--json']); let beats = { bpm: null, beatTimes: [] };
try { beats = jsonFrom(beatsRaw.stdout); } catch { /* no steady beat */ }
const near = t => beats.beatTimes.reduce((b, x) => Math.abs(x - t) < Math.abs(b - t) ? x : b, Infinity);

const cuts = [0, ...changes.map(c => c.onset), p.duration];
const sections = cuts.slice(0, -1).map((a, i) => { const b = cuts[i + 1]; return { start: a, end: b, ...(b - a >= 0.5 ? loudness(file, a, b - a) : {}) }; });
// The drop = the rise INTO the loudest section (not the biggest relative jump).
const drop = changes.filter(c => c.d > 0).map(c => ({ ...c, after: sections.find(s => s.start === c.onset)?.I ?? -99 })).sort((a, b) => b.after - a.after)[0];

console.log(`${file}\n${p.duration}s | ${p.audio} | bpm ${beats.bpm ?? '?'} (${beats.beatTimes.length} beats)`);
console.log('\nsections (gain dB to reach: music-only -16 LUFS | bed under dialogue -28):');
for (const s of sections) console.log(`  ${s.start.toFixed(2)}-${s.end.toFixed(2)}  I ${s.I ?? '-'}  TP ${s.TP ?? '-'}  gain ${s.I != null ? `${round(-16 - s.I, 1)} | ${round(-28 - s.I, 1)}` : '-'}`);
console.log('\nchanges:'); for (const c of changes) console.log(`  ${c.d > 0 ? 'RISE' : 'FALL'} ${c.d} LU onset ${c.onset}s (frame ${c.frame} @${fps}) nearest beat ${round(near(c.onset), 3)}`);
if (drop) {
  console.log(`\nDROP: ${drop.onset}s = frame ${drop.frame}. Land the hit ON frame ${drop.frame}: tween end <= ${round(drop.frame / fps, 4)}s; clip switches at ${round(drop.frame / fps - 0.017, 3)}s.`);
  console.log(`beats after drop: ${beats.beatTimes.filter(b => b >= drop.onset - 0.05).slice(0, 16).map(b => round(b, 3)).join(', ')}`);
  // Bars: count 1-2-3-4 from the drop. Cutting on bar starts keeps a montage on the phrase.
  const d0 = beats.beatTimes.findIndex(b => b >= drop.onset - 0.05);
  if (d0 >= 0) console.log(`bars from the drop (every 4 beats): ${beats.beatTimes.map((b, i) => [b, i]).filter(([, i]) => i >= d0 && (i - d0) % 4 === 0).map(([b, i]) => `b${i} ${round(b, 3)}`).join(', ')}`);
}
// Hits: sharp clicks (shutters, snaps, hi-hats) in a window, from high-passed energy in 2 ms steps.
let hits = [];
if (typeof opt.hits === 'string') {
  const [a, b] = opt.hits.split('-').map(Number);
  const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-ss', a, '-t', b - a, '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { encoding: 'buffer' });
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4)), hop = 32, e = [];
  for (let i = 0; i + hop < x.length; i += hop) { let v = 0; for (let j = i + 1; j < i + hop; j++) v += (x[j] - x[j - 1]) ** 2; e.push(v); }
  const med = [...e].sort((p, q) => p - q)[e.length >> 1] || 1e-12;
  for (let k = 2; k < e.length - 2; k++) {
    if (e[k] > med * 25 && e[k] >= e[k - 1] && e[k] > e[k + 1] && e[k] > e[k - 2] && e[k] > e[k + 2]) {
      const t = a + (k * hop) / 16000;
      if (!hits.length || t - hits.at(-1) > 0.06) hits.push(round(t, 3));   // a click-clack pair counts once
    }
  }
  console.log(`\nhits ${opt.hits}s: ${hits.map(t => `${t} (f${Math.round(t * fps)})`).join(', ') || 'none'}`);
}
const peakGain = Math.max(...sections.filter(s => s.I != null).map(s => -16 - s.I));
console.log(`\nmix: data-volume ~ ${round(Math.min(3.98, 10 ** (Math.min(12, peakGain) / 20)), 3)} covers the quietest section; shape the rest with 'skill mix lane'.`);
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ file, duration: p.duration, fps, bpm: beats.bpm, beats: beats.beatTimes, sections, changes, drop, hits }, null, 2));
