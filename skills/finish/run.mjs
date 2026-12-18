// skill finish pre <project> ["extra times"] [--full] -> guard, check (+triage), fresh frames, review of what changed, review pack
// skill finish ship <project> [export dir] [--force] [--workers 2] -> guard, reviewed, render, deliver
// One engine process at a time, foreground; idle warm checks and orphaned Chrome are closed after every step.
import fs from 'node:fs';
import path from 'node:path';
import { flags, projectDir, run, die, guard, cleanup, ROOT } from '../lib.mjs';
import { snapshotState, diff, timesFor } from './delta.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['full', 'force']);
const [mode, name, extra] = pos;
if (!['pre', 'ship'].includes(mode) || !name) die('Usage: skill finish pre <project> ["extra times"] [--full] | skill finish ship <project> [export dir] [--force] [--workers 2]');
const dir = projectDir(name);
const EDITOR = path.join(ROOT, 'scripts', 'editor.mjs'), SK = n => path.join(ROOT, 'skills', n, 'run.mjs');
const node = (args, inherit = false) => run(process.execPath, args, { cwd: ROOT, ...(inherit ? { stdio: 'inherit' } : {}) });
const tail = (r, n = 3) => `${r.stdout || ''}${r.stderr || ''}`.trim().split(/\r?\n/).filter(l => l.trim() && !/^\s*(at |\+ |~|CategoryInfo|FullyQualified)/.test(l)).slice(-n).join('\n');
const step = (label, fn) => { const t0 = Date.now(); const r = fn(); console.log(`[${label}] ${((Date.now() - t0) / 1000).toFixed(1)} s`); cleanup(); return r; };

// Windows counts commit headroom, macOS available memory (it compresses and swaps before apps fail).
guard({ needGB: process.platform === 'darwin' ? (mode === 'ship' ? 3 : 2) : (mode === 'ship' ? 8 : 6) });
try {
  if (mode === 'pre') {
    const chk = step('check', () => node([EDITOR, 'check', name]));
    if (chk.status) { node([SK('check-triage'), name], true); die('Check failed: fix the findings above, then re-run finish pre.'); }
    console.log(tail(chk, 1));
    // Review only what changed since the last pre: the stills around each changed cut, title or move.
    // A first run, --full, or a change outside timed elements (styles, scripts) gets the full seam review.
    const stateFile = path.join(dir, 'frames', 'review-state.json'), cur = snapshotState(dir);
    const prev = !opt.full && fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null;
    const duration = +cur.index.match(/data-composition-id="main"[^>]*data-duration="([\d.]+)"/)?.[1];
    let d = opt.full ? { full: '--full' } : diff(prev, cur);
    const deltaTimes = d.full ? [] : timesFor(d.windows, duration);
    if (!d.full && deltaTimes.length > 48) d = { full: `${d.windows.length} changed windows` };
    const extras = [...(extra ? String(extra).split(',') : []), ...deltaTimes].filter(Boolean).join(',');
    const fr = step('frames', () => node([EDITOR, 'frames', name, extras]));
    if (fr.status) die(`frames failed:\n${tail(fr, 6)}`);
    if (d.full) {
      console.log(`review: full (${d.full})`);
      const sn = step('snapshot', () => node([EDITOR, 'hf', name, 'snapshot', '--review', '--output', 'frames/review']));
      if (sn.status) die(`snapshot failed:\n${tail(sn, 6)}`);
    } else {
      fs.rmSync(path.join(dir, 'frames', 'review'), { recursive: true, force: true });   // its seams show the old edit
      console.log(deltaTimes.length ? `review: only what changed: ${d.windows.length} window(s), ${deltaTimes.length} stills${d.audio ? ', plus audio' : ''}. The rest was reviewed last time; --full re-checks everything.`
        : `review: picture unchanged${d.audio ? ' (audio-only edit)' : ''}: only the required stills need a look.`);
    }
    node([SK('review-pack'), name], true);
    fs.writeFileSync(stateFile, JSON.stringify(cur));
    console.log(`\nOpen every image above. Fix and re-run pre if anything is wrong; otherwise: ./edit skill finish ship ${name} [export dir]`);
  } else {
    const rv = step('reviewed', () => node([EDITOR, 'reviewed', name]));
    if (rv.status) die(`reviewed refused:\n${tail(rv, 4)}\n(Any edit after the last frames export voids it: run finish pre again.)`);
    const rd = step('render', () => node([EDITOR, 'render', name, ...(opt.workers ? ['--workers', opt.workers] : [])]));
    console.log(tail(rd, 2));
    if (rd.status) die('Render failed (output above).');
    node([SK('review-pack'), name], true);   // compare-* = snapshot vs decoded MP4: open them
    if (pos[2]) node([SK('deliver'), name, pos[2], ...(opt.force ? ['--force'] : [])], true);
    else console.log(`Rendered to out/${name}.mp4. Open compare-*, then: ./edit skill deliver ${name} "<dir>"`);
  }
} finally { cleanup(); }
