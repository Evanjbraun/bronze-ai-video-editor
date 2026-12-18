// skill mix lane <spec.json>        -> data-volume + data-automation for the music <audio>
// skill mix measure <file> [--step 0.5]
// skill mix draft <project> [--keep] -> fast draft render, measure, delete
import fs from 'node:fs';
import path from 'node:path';
import { flags, measure, measureText, series, bucket, hf, projectDir, die, round, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['keep']);
const [cmd, target] = pos;

function timeline(file, step) {
  return bucket(series(file, { kind: 'M' }), step).map(x => `${x.t}:${Math.round(x.v)}`).join(' ');
}

if (cmd === 'lane') {
  if (!target) die('Usage: skill mix lane <spec.json>');
  // spec: { levels: [[t, dB]...] total music gain, piecewise linear;
  //         ducks: [[start, end, dB]...]; ramp: [down, up] seconds (default [0.1, 0.15]);
  //         intake: "path/intake.json", place: { "07-not-even-close-baby": 39 | [39, dB] }, duckDb: -13 }
  const spec = JSON.parse(fs.readFileSync(target, 'utf8'));
  const [down, up] = spec.ramp || [0.1, 0.15];
  const ducks = (spec.ducks || []).map(d => [...d]);
  if (spec.intake && spec.place) {
    const items = JSON.parse(fs.readFileSync(path.resolve(path.dirname(target), spec.intake), 'utf8')).items;
    for (const [name, v] of Object.entries(spec.place)) {
      const [at, db] = Array.isArray(v) ? v : [v, spec.duckDb ?? -13];
      const c = items.find(x => x.name.replace(/\.[^.]+$/, '') === name && x.active);
      if (!c) die(`No speech windows for ${name} in intake.json`);
      for (const [s, e] of c.active) ducks.push([round(at + s, 3), round(at + e, 3), db]);
    }
  }
  ducks.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const d of ducks) { const l = merged.at(-1); if (l && d[0] - l[1] < down + up + 0.15) { l[1] = Math.max(l[1], d[1]); l[2] = Math.min(l[2], d[2]); } else merged.push(d); }
  const lv = spec.levels;
  const at = t => { if (t <= lv[0][0]) return lv[0][1]; for (let i = 1; i < lv.length; i++) if (t <= lv[i][0]) { const [t0, g0] = lv[i - 1], [t1, g1] = lv[i]; return t1 === t0 ? g1 : g0 + (g1 - g0) * (t - t0) / (t1 - t0); } return lv.at(-1)[1]; };
  let pts = lv.filter(([t]) => !merged.some(([s, e]) => t > s - down && t < e + up));
  for (const [s, e, g] of merged) pts.push([s - down, at(s - down)], [s, g], [e, g], [e + up, at(e + up)]);
  pts = pts.filter(([t]) => t >= 0).sort((a, b) => a[0] - b[0]);
  const base = Math.min(12, Math.max(...pts.map(p => p[1])));
  const points = pts.map(([t, g]) => ({ t: round(t, 3), v: round(Math.min(1, 10 ** ((g - base) / 20)), 4) }));
  console.log(`data-volume="${round(10 ** (base / 20), 3)}" data-automation='${JSON.stringify({ version: 1, lanes: [{ target: 'volume', points }] })}'`);
  console.log(`\n${points.length} points, base +${base} dB; ducks: ${merged.map(([s, e, g]) => `${round(s)}-${round(e)}@${g}dB`).join(' ')}`);
} else if (cmd === 'measure') {
  if (!target || !fs.existsSync(target)) die('Usage: skill mix measure <file> [--step 0.5]');
  const m = measure(target);
  console.log(measureText(m));
  if (m.audio) console.log(`momentary LUFS (${+(opt.step || 0.5)}s): ${timeline(target, +(opt.step || 0.5))}`);
} else if (cmd === 'draft') {
  const dir = projectDir(target), out = path.join(ROOT, '.tmp', `mix-draft-${target}.mp4`);
  const r = hf(['render', '--format', 'mp4', '--fps', '30', '--quality', 'draft', '--workers', '2', '--output', out], dir);
  if (!fs.existsSync(out)) die(`Draft render failed:\n${(r.stderr || r.stdout).slice(-2000)}`);
  const m = measure(out);
  console.log(measureText(m));
  console.log(`momentary LUFS (0.5s): ${timeline(out, 0.5)}`);
  if (!opt.keep) fs.rmSync(out, { force: true }); else console.log(`kept ${out}`);
} else die('Usage: skill mix <lane|measure|draft> ...');
