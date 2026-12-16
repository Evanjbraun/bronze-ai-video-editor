// skill finish pre <project> ["extra times"]   -> guard, check (+triage), fresh frames, review snapshot, review pack
// skill finish ship <project> [export dir] [--force] -> guard, reviewed, render, deliver
// One engine process at a time, foreground; idle warm checks and orphaned Chrome are closed after every step.
import path from 'node:path';
import { flags, projectDir, run, die, guard, cleanup, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
const [mode, name, extra] = pos;
if (!['pre', 'ship'].includes(mode) || !name) die('Usage: skill finish pre <project> ["extra times"] | skill finish ship <project> [export dir] [--force]');
projectDir(name);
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
    const fr = step('frames', () => node([EDITOR, 'frames', name, extra || '']));
    if (fr.status) die(`frames failed:\n${tail(fr, 6)}`);
    const sn = step('snapshot', () => node([EDITOR, 'hf', name, 'snapshot', '--review', '--output', 'frames/review']));
    if (sn.status) die(`snapshot failed:\n${tail(sn, 6)}`);
    node([SK('review-pack'), name], true);
    console.log(`\nOpen every image above. Fix and re-run pre if anything is wrong; otherwise: ./edit skill finish ship ${name} [export dir]`);
  } else {
    const rv = step('reviewed', () => node([EDITOR, 'reviewed', name]));
    if (rv.status) die(`reviewed refused:\n${tail(rv, 4)}\n(Any edit after the last frames export voids it: run finish pre again.)`);
    const rd = step('render', () => node([EDITOR, 'render', name]));
    console.log(tail(rd, 2));
    if (rd.status) die('Render failed (output above).');
    node([SK('review-pack'), name], true);   // compare-* = snapshot vs decoded MP4: open them
    if (pos[2]) node([SK('deliver'), name, pos[2], ...(opt.force ? ['--force'] : [])], true);
    else console.log(`Rendered to out/${name}.mp4. Open compare-*, then: ./edit skill deliver ${name} "<dir>"`);
  }
} finally { cleanup(); }
