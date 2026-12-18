// Shared helpers for skills/*/run.mjs. Run skills through the engine so portable Node + env are set:
//   ./edit skill <name> [args]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

export const ROOT = process.env.HF_ROOT || fileURLToPath(new URL('..', import.meta.url));
export const CLI = process.env.HF_CLI || path.join(ROOT, '.tools/hyperframes/node_modules/hyperframes/bin/hyperframes.mjs');
export const FFMPEG = process.env.HYPERFRAMES_FFMPEG_PATH || 'ffmpeg';
export const FFPROBE = process.env.HYPERFRAMES_FFPROBE_PATH || 'ffprobe';
const FONT = ['C:/Windows/Fonts/arialbd.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'].find(f => fs.existsSync(f));

export function die(msg) { console.error(msg); process.exit(1); }
export function run(exe, args, opts = {}) {
  const r = spawnSync(exe, args.map(String), { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, windowsHide: true, ...opts });
  if (r.error) throw r.error;
  return r;
}
export const ff = args => run(FFMPEG, ['-hide_banner', '-nostats', ...args]);
export function ffOk(args) { const r = ff(['-loglevel', 'error', '-y', ...args]); if (r.status) die(`ffmpeg failed:\n${r.stderr}`); }
export function hf(args, cwd = ROOT) { return run(process.execPath, [CLI, ...args], { cwd, env: { ...process.env, PWD: cwd, HYPERFRAMES_PLUGIN_CWD: cwd } }); }
export function jsonFrom(text) { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); }
export const projectDir = name => { const d = path.join(ROOT, 'projects', name || ''); if (!name || !fs.existsSync(path.join(d, 'index.html'))) die(`No project: ${name}`); return d; };
export const sha256 = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
export const round = (x, n = 2) => +(+x).toFixed(n);

export function flags(argv, booleans = []) { // positional args + --key value / --flag
  const pos = [], opt = {}; // a yes/no flag (booleans) never takes the next arg as its value
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const v = argv[i + 1], k = a.slice(2);
    if (booleans.includes(k) || v === undefined || v.startsWith('--')) opt[k] = true; else { opt[k] = v; i++; }
  }
  return { pos, opt };
}

// An empty output folder for a skill. Its default under .tmp is cleared; a folder the user named with
// --out is cleared only if this skill made it, so --out can never wipe footage or frames.
export function freshDir(out, skill, inputs = []) {
  const under = (dir, p) => { const r = path.relative(dir, p); return !r.startsWith('..') && !path.isAbsolute(r); };
  const mark = path.join(out, `.made-by-${skill}`), tmp = path.join(ROOT, '.tmp');
  if (inputs.some(f => under(out, path.resolve(f)))) die(`${out} holds the input: pick another --out folder.`);
  const ours = (under(tmp, out) && path.relative(tmp, out) !== '') || fs.existsSync(mark);
  if (!ours && fs.existsSync(out) && fs.readdirSync(out).length) die(`${out} has files ${skill} didn't make: pick an empty or new --out folder.`);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(mark, '');
}

export function probe(file) {
  const r = run(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  if (r.status) die(`ffprobe failed: ${file}`);
  const d = JSON.parse(r.stdout), v = d.streams.find(s => s.codec_type === 'video'), a = d.streams.find(s => s.codec_type === 'audio');
  const [n, den] = (v?.avg_frame_rate || '0/1').split('/').map(Number);
  return { duration: round(d.format.duration, 3), width: v?.width ?? null, height: v?.height ?? null,
    fps: den ? round(n / den, 3) : null, vcodec: v?.codec_name ?? null, pix: v?.pix_fmt ?? null,
    frames: v?.nb_frames ? +v.nb_frames : null, audio: a ? `${a.codec_name} ${a.sample_rate}Hz ${a.channels}ch` : null,
    sampleRate: a ? +a.sample_rate : null, bytes: +d.format.size };
}

// Integrated loudness / LRA / true peak (optionally of a slice).
export function loudness(file, ss, t) {
  const pre = ss != null ? ['-ss', ss, '-t', t] : [];
  const e = ff([...pre, '-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr;
  const s = e.slice(e.lastIndexOf('Summary:'));
  const g = re => { const m = s.match(re); return m ? (m[1] === '-inf' ? -120 : +m[1]) : NaN; };
  return { I: g(/I:\s+(-?[\d.]+|-inf) LUFS/), LRA: g(/LRA:\s+(-?[\d.]+) LU/), TP: g(/Peak:\s+(-?[\d.]+|-inf) dBFS/) };
}

// Time series: kind 'rms' = RMS dB per `win` seconds; kind 'M' = EBU momentary LUFS (100 ms hop).
export function series(file, { win = 0.1, ss, t, kind = 'rms' } = {}) {
  const pre = ss != null ? ['-ss', ss, '-t', t] : [];
  const sr = probe(file).sampleRate || 48000;
  const af = kind === 'rms'
    ? `asetnsamples=n=${Math.round(sr * win)}:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level`
    : 'ebur128=metadata=1,ametadata=print:key=lavfi.r128.M';
  const e = ff([...pre, '-i', file, '-map', '0:a:0', '-af', af, '-f', 'null', '-']).stderr;
  const out = []; let tt = null;
  for (const line of e.split(/\r?\n/)) {
    const p = line.match(/pts_time:([\d.]+)/); if (p) { tt = +p[1]; continue; }
    const m = line.match(/(?:RMS_level|r128\.M)=(-?[\d.]+|-inf)/);
    if (m && tt != null) out.push({ t: round(tt + (+ss || 0), 3), v: m[1] === '-inf' ? -120 : round(m[1], 1) });
  }
  return out;
}
export function bucket(s, step) { // first value per `step` bucket
  const m = new Map();
  for (const p of s) { const b = round(Math.floor(p.t / step + 1e-6) * step, 3); if (!m.has(b)) m.set(b, p.v); }
  return [...m].map(([t, v]) => ({ t, v }));
}

// Delivery/mix verification of any media file.
export function measure(file) {
  const out = probe(file);
  if (out.vcodec) out.decodeErrors = (run(FFMPEG, ['-v', 'error', '-i', file, '-f', 'null', '-']).stderr || '').trim().split(/\r?\n/).filter(Boolean).length;
  if (out.audio) {
    Object.assign(out, loudness(file));
    const a = ff(['-i', file, '-map', '0:a:0', '-af', 'astats=measure_overall=Peak_level+Flat_factor:measure_perchannel=none', '-f', 'null', '-']).stderr;
    out.peakDb = round(a.match(/Peak level dB:\s*(-?[\d.]+)/)?.[1] ?? NaN, 1);
    out.flat = round(a.match(/Flat factor:\s*([\d.]+)/)?.[1] ?? NaN, 3);
  }
  return out;
}
export function measureText(m) {
  const v = m.vcodec ? `${m.duration}s ${m.frames ?? '?'}f ${m.width}x${m.height} ${m.fps}fps ${m.vcodec} ${m.pix}` : `${m.duration}s`;
  const lines = [`${v} | ${m.audio ?? 'no audio'} | ${(m.bytes / 1048576).toFixed(2)} MiB`];
  if (m.decodeErrors != null) lines.push(`full decode errors: ${m.decodeErrors}`);
  if (m.audio) lines.push(`loudness I ${m.I} LUFS ${m.I >= -16.5 && m.I <= -13.5 ? 'OK' : 'CHECK (social -16..-14)'} | LRA ${m.LRA} | true peak ${m.TP} dBTP ${m.TP <= -0.9 ? 'OK' : 'TOO HOT'} | flat ${m.flat} ${m.flat > 0 ? 'CLIPPING' : '(no clipping)'}`);
  return lines.join('\n');
}

// ffmpeg drawtext; `raw` skips sanitising (for expressions like %{pts\:hms}).
export function drawtext(text, { size = 22, color = 'yellow', x = 6, y = 6, raw = false } = {}) {
  const t = raw ? text : String(text).replace(/[^\w .#+\-]/g, '');
  return `drawtext=${FONT ? `fontfile='${FONT.replace(':', '\\:')}':` : ''}text='${t}':x=${x}:y=${y}:fontsize=${size}:fontcolor=${color}:box=1:boxcolor=black@0.8`;
}
// Stack images vertically/horizontally (handles n=1).
export function stack(files, out, dir = 'v') {
  if (files.length === 1) { fs.copyFileSync(files[0], out); return out; }
  ffOk([...files.flatMap(f => ['-i', f]), '-filter_complex', `${dir}stack=inputs=${files.length}`, out]);
  return out;
}
// Tile labelled thumbnails into cols x rows sheets; returns sheet paths.
export function tile(items, outPrefix, { cols = 6, rows = 4, w = 300, h = 533 } = {}) {
  const tmp = fs.mkdtempSync(outPrefix + '-t'); const sheets = [];
  items.forEach((it, i) => ffOk(['-i', it.file, '-vf', `scale=${w}:${h},${drawtext(it.label)}`, path.join(tmp, `${String(i + 1).padStart(4, '0')}.png`)]));
  ffOk(['-framerate', 1, '-i', path.join(tmp, '%04d.png'), '-vf', `tile=${cols}x${rows}:padding=4:color=gray`, `${outPrefix}-%d.png`]);
  for (let i = 1; fs.existsSync(`${outPrefix}-${i}.png`); i++) sheets.push(`${outPrefix}-${i}.png`);
  fs.rmSync(tmp, { recursive: true, force: true });
  return sheets;
}

// ---- Engine process guard (Windows, macOS). `check` and `render` leave warmCheck.js + headless Chrome alive ~5 min,
// and a stopped background task orphans them; with too little free memory that crashes other apps.
const WIN = process.platform === 'win32', MAC = process.platform === 'darwin';
const lc = s => String(s || '').toLowerCase().replace(/\//g, '\\').replace(/\\+$/, '');
const exeName = p => lc(p.Name).split('\\').pop().replace(/\.exe$/, '');
// Free memory as the OS judges it: Windows commit headroom; macOS free + inactive + speculative + purgeable pages.
export const MEMORY = WIN ? 'commit memory free' : 'memory available';
export function parseVmStat(text) {
  const page = +(text.match(/page size of (\d+) bytes/)?.[1] || 4096);
  const pages = k => +(text.match(new RegExp(`^Pages ${k}:\\s+(\\d+)`, 'm'))?.[1] || 0);
  return round((pages('free') + pages('inactive') + pages('speculative') + pages('purgeable')) * page / 1073741824, 1);
}
export function parsePsColumn(text) { // `ps -o pid=,<col>=` output -> Map(pid -> value)
  return new Map(text.split('\n').map(l => l.match(/^\s*(\d+)\s+(.*?)\s*$/)).filter(Boolean).map(m => [+m[1], m[2]]));
}
function snapshot() { // { free GB, procs: [{ ProcessId, ParentProcessId, Name, CommandLine }], top: [{ ProcessName, gb }] }
  if (WIN) {
    const ps = "$ErrorActionPreference='SilentlyContinue'; $os=Get-CimInstance Win32_OperatingSystem; " +
      "$p=@(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine); " +
      "$t=@(Get-Process | Sort-Object PrivateMemorySize64 -Descending | Select-Object -First 3 Id,ProcessName,@{n='gb';e={[math]::Round($_.PrivateMemorySize64/1GB,1)}}); " +
      "[pscustomobject]@{free=[math]::Round($os.FreeVirtualMemory/1MB,1); procs=$p; top=$t} | ConvertTo-Json -Depth 3 -Compress";
    const d = JSON.parse(run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps]).stdout || '{}');
    return { free: d.free ?? null, procs: [].concat(d.procs || []), top: [].concat(d.top || []) };
  }
  if (MAC) {
    const col = c => parsePsColumn(run('ps', ['-axww', '-o', `pid=,${c}=`]).stdout || '');
    const ppid = col('ppid'), rss = col('rss'), comm = col('comm'), args = col('command');
    const procs = [...args].map(([pid, cmd]) => ({ ProcessId: pid, ParentProcessId: +ppid.get(pid), Name: comm.get(pid) || '', CommandLine: cmd, kb: +rss.get(pid) || 0 }));
    const top = [...procs].sort((a, b) => b.kb - a.kb).slice(0, 3).map(p => ({ ProcessName: exeName(p), gb: round(p.kb / 1048576, 1) }));
    return { free: parseVmStat(run('vm_stat', []).stdout || ''), procs, top };
  }
  return { free: null, procs: [], top: [] };
}
export function engineState() {
  const d = snapshot(), procs = d.procs, live = new Set(procs.map(p => p.ProcessId));
  const root = lc(ROOT), mine = procs.filter(p => lc(p.CommandLine).includes(root));
  const mineIds = new Set(mine.map(p => p.ProcessId)), me = new Set([process.pid, process.ppid]);
  const warm = mine.filter(p => lc(p.CommandLine).includes('warmcheck.js'));
  const preview = mine.filter(p => /\bpreview\b/.test(lc(p.CommandLine)) && exeName(p) === 'node');
  const busy = mine.filter(p => exeName(p) === 'node' && !me.has(p.ProcessId) && lc(p.CommandLine).includes('hyperframes')
    && !warm.includes(p) && !preview.includes(p) && !mineIds.has(p.ParentProcessId));
  // An orphan's parent is gone; on macOS it is re-parented to launchd (pid 1).
  const orphaned = p => !live.has(p.ParentProcessId) || (!WIN && p.ParentProcessId === 1);
  const orphans = mine.filter(p => orphaned(p) && (exeName(p) === 'chrome-headless-shell' || lc(p.CommandLine).includes('windowsowntreekill')));
  return { free: d.free, top: d.top, mine, warm, busy, preview, orphans };
}
export function killTree(pid) {
  if (WIN) return run('taskkill', ['/PID', pid, '/T', '/F']);
  const kids = new Map();
  for (const p of snapshot().procs) kids.set(p.ParentProcessId, [...(kids.get(p.ParentProcessId) || []), p.ProcessId]);
  const tree = [], add = id => { tree.push(id); (kids.get(id) || []).forEach(add); };
  add(+pid);
  for (const id of tree.reverse()) { try { process.kill(id, 'SIGKILL'); } catch { /* already gone */ } }
}
// Close idle warm checks and orphans; refuse to start a second engine run or a run without memory headroom.
export function guard({ needGB = 6, quiet = false } = {}) {
  let s = engineState(); const closed = s.warm.length + s.orphans.length;
  [...s.warm, ...s.orphans].forEach(p => killTree(p.ProcessId));
  if (closed) s = engineState();
  if (s.busy.length) die(`Another engine run is active (pid ${s.busy.map(p => p.ProcessId).join(', ')}). Wait for it, or end it (${WIN ? 'taskkill /PID <pid> /T /F' : 'kill <pid>'}) if it is yours and stuck.`);
  if (s.free != null && s.free < needGB) die(`Only ${s.free} GB ${MEMORY} (need ${needGB}). Top: ${s.top.map(t => `${t.ProcessName} ${t.gb} GB`).join(', ')}. Free memory before running Chrome.`);
  if (!quiet) console.log(`guard: ${s.free ?? '?'} GB ${MEMORY} · closed ${closed} idle engine process(es)${s.preview.length ? ` · preview server running (pid ${s.preview.map(p => p.ProcessId).join(', ')})` : ''}`);
  return s;
}
export function cleanup() { // after a step: close warm checks + orphans, report anything left
  const s = engineState(); [...s.warm, ...s.orphans].forEach(p => killTree(p.ProcessId));
  const left = engineState().mine.filter(p => !lc(p.CommandLine).includes('skills\\') && !/editor\.mjs/i.test(p.CommandLine) && !/\bpreview\b/i.test(p.CommandLine) && p.ProcessId !== process.pid);
  console.log(`cleanup: closed ${s.warm.length + s.orphans.length}, ${left.length} engine process(es) left${left.length ? ': ' + left.map(p => p.ProcessId).join(', ') : ''}`);
  return left;
}
