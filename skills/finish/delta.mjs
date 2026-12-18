// What changed since the last review? Compares index.html line by line with the copy saved at the last
// `finish pre`, plus composition and asset fingerprints. Returns the time windows to re-check, or full.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const hash = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const walk = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

export function snapshotState(dir) {
  const rel = f => path.relative(dir, f).replace(/\\/g, '/');
  return {
    index: fs.readFileSync(path.join(dir, 'index.html'), 'utf8'),
    comps: Object.fromEntries(walk(path.join(dir, 'compositions')).filter(f => f.endsWith('.html')).map(f => [rel(f), hash(f)])),
    assets: Object.fromEntries(walk(path.join(dir, 'assets')).map(f => { const s = fs.statSync(f); return [rel(f), `${s.size}:${Math.round(s.mtimeMs)}`]; })),
  };
}

// -> { full: reason } | { windows: [[a, b]...], audio: bool }
export function diff(prev, cur) {
  if (!prev) return { full: 'no earlier review' };
  const attr = (l, a) => l.match(new RegExp(`\\s${a}="([^"]*)"`))?.[1];
  const lines = t => new Set(t.split(/\r?\n/).map(l => l.trim()).filter(Boolean));
  const a = lines(prev.index), b = lines(cur.index), changed = [...a].filter(l => !b.has(l)).concat([...b].filter(l => !a.has(l)));
  const windows = []; let audio = false;
  const hostWindow = src => [...b, ...a].filter(l => attr(l, 'data-composition-src') === src).map(l => [+attr(l, 'data-start'), +attr(l, 'data-start') + +attr(l, 'data-duration')]);
  for (const l of changed) {
    if (l.startsWith('<!--')) continue;
    if (/^<audio\b/.test(l)) { audio = true; continue; }
    if (/^<(video|div|img)\b/.test(l) && attr(l, 'data-start') != null) { windows.push([+attr(l, 'data-start'), +attr(l, 'data-start') + +(attr(l, 'data-duration') || 0)]); continue; }
    if (/^tl\.(fromTo|to|from|set)\(/.test(l)) {
      const at = l.match(/,\s*([\d.]+)\);$/)?.[1], dur = l.match(/duration:\s*([\d.]+)/)?.[1];
      if (at == null) return { full: `tween without a time: ${l.slice(0, 80)}` };
      windows.push([+at, +at + +(dur || 0)]); continue;
    }
    if (/^<div\b[^>]*class="cam"/.test(l) || l === '</div>') continue;
    return { full: `changed outside a timed element: ${l.slice(0, 80)}` };
  }
  for (const [f, h] of Object.entries(cur.comps)) if (prev.comps[f] !== h) {
    const w = hostWindow(f); if (!w.length) return { full: `${f} changed and is not mounted from index.html` };
    // Start, middle and end stills can miss a change inside a long one (an event at 10 s of a 55 s HUD).
    if (w.some(([s, e]) => e - s > 3)) return { full: `${f} changed and runs longer than 3 s` };
    windows.push(...w);
  }
  for (const [f, s] of Object.entries(cur.assets)) if (prev.assets[f] && prev.assets[f] !== s) {
    const w = [...b].filter(l => attr(l, 'src') === f).map(l => [+attr(l, 'data-start'), +attr(l, 'data-start') + +(attr(l, 'data-duration') || 0)]);
    if (!w.length) return { full: `asset ${f} changed` }; windows.push(...w);
  }
  const seen = new Set();
  return { windows: windows.filter(w => { const k = w.map(x => x.toFixed(3)).join('-'); return !seen.has(k) && seen.add(k); }), audio };
}

// Stills to look at for each changed window: either side of its start, its middle and its end.
export function timesFor(windows, duration) {
  const t = new Set();
  for (const [s, e] of windows) for (const x of [s - 0.04, s + 0.02, (s + e) / 2, e - 0.04]) if (x >= 0 && x < duration) t.add(+x.toFixed(3));
  return [...t].sort((x, y) => x - y);
}
