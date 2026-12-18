// Closes a background preview nobody is using. Studio writes every edit straight to the project's files,
// so the work is already saved: when nothing in projects/<p> has changed for the idle time, this runs
// `preview --stop` (the engine's own clean shutdown) and exits. It also exits when the preview stops.
//   node scripts/preview-idle.mjs <project> <minutes> <server url>   (started by ./edit preview)
import './env.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, '.tools/hyperframes/node_modules/hyperframes/bin/hyperframes.mjs');
const [name, minutes, server] = process.argv.slice(2);
const dir = path.join(root, 'projects', name), idleMs = +minutes * 60_000;
const CHECK_MS = Math.min(60_000, idleMs / 4);
const log = msg => fs.appendFileSync(path.join(root, '.tmp', `preview-idle-${name}.log`), `${new Date().toISOString()} ${msg}\n`);

// Newest change anywhere in the project: files, and folders (a file added or deleted).
function newest(d) {
  let t = 0;
  try {
    t = fs.statSync(d).mtimeMs;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      t = Math.max(t, e.isDirectory() ? newest(p) : fs.statSync(p).mtimeMs);
    }
  } catch { /* removed while looking */ }
  return t;
}
async function alive() {
  try { await fetch(server, { signal: AbortSignal.timeout(5000) }); return true; } catch { return false; }
}

const since = Date.now();   // a project untouched for days still gets the full idle time
log(`watching ${name}: closes after ${minutes} min with no changes (${server})`);
for (;;) {
  await new Promise(r => setTimeout(r, CHECK_MS));
  if (!(await alive())) { log('preview already stopped'); break; }
  const quiet = Date.now() - Math.max(since, newest(dir));
  if (quiet < idleMs) continue;
  const r = spawnSync(process.execPath, [cli, 'preview', '--stop'], {
    cwd: dir, env: { ...process.env, PWD: dir, HYPERFRAMES_PLUGIN_CWD: dir }, encoding: 'utf8', windowsHide: true,
  });
  log(r.status === 0 ? `stopped after ${+(quiet / 60_000).toFixed(1)} min with no changes` : `stop failed: ${(r.stderr || r.stdout || '').trim()}`);
  break;
}
fs.rmSync(path.join(root, '.tmp', `preview-idle-${name}.pid`), { force: true });
