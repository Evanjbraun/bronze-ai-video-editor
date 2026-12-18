import './env.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.resolve(root, '.tools/hyperframes/node_modules/hyperframes/bin/hyperframes.mjs');
const ffmpeg = process.env.HYPERFRAMES_FFMPEG_PATH || 'ffmpeg';
const ffprobe = process.env.HYPERFRAMES_FFPROBE_PATH || 'ffprobe';
const [command, ...args] = process.argv.slice(2);
const fail = message => { throw new Error(message); };
const json = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

function run(exe, argv, cwd = root, capture = false) {
  const result = spawnSync(exe, argv.map(String), {
    cwd, env: { ...process.env, PWD:cwd, HYPERFRAMES_PLUGIN_CWD:cwd }, windowsHide: true,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) fail(`${path.basename(exe)} failed (${result.status}).\n${result.stderr || result.stdout || ''}`);
  return capture ? result.stdout : '';
}
function hf(argv, cwd = root, capture = false) { return run(process.execPath, [cli, ...argv], cwd, capture); }
// A background preview that closes itself after --idle minutes (default PREVIEW_IDLE_MINUTES or 120) with no
// change to the project's files. Studio saves each edit to those files, so closing loses nothing; 0 keeps it open.
function preview(dir, name, argv) {
  const i = argv.indexOf('--idle'), rest = i < 0 ? argv : argv.filter((_, k) => k !== i && k !== i + 1);
  const idle = Number(i < 0 ? (process.env.PREVIEW_IDLE_MINUTES ?? 120) : argv[i + 1]);
  if (!(idle >= 0)) fail('--idle takes minutes: 120 by default, 0 to keep the preview open.');
  const r = spawnSync(process.execPath, [cli, 'preview', '--background', '--no-open', ...rest], {
    cwd: dir, env: { ...process.env, PWD: dir, HYPERFRAMES_PLUGIN_CWD: dir }, encoding: 'utf8', windowsHide: true, timeout: 180_000,
  });
  if (r.error) throw r.error;
  process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
  if (r.status !== 0) fail(`preview failed (${r.status}).`);
  const server = (r.stdout || '').match(/Server\s+(https?:\/\/\S+)/)?.[1];
  if (!idle || !server || rest.some(a => ['--stop', '--context', '--selection'].includes(a))) return;
  const pidFile = path.join(root, '.tmp', `preview-idle-${name}.pid`);
  const running = pid => { try { return process.kill(pid, 0); } catch { return false; } };
  if (fs.existsSync(pidFile) && running(+fs.readFileSync(pidFile, 'utf8'))) return console.log(`Closes itself after ${idle} min with no changes.`);
  fs.mkdirSync(path.dirname(pidFile), { recursive: true });
  const watcher = spawn(process.execPath, [path.join(root, 'scripts', 'preview-idle.mjs'), name, idle, server], { detached: true, stdio: 'ignore', windowsHide: true });
  fs.writeFileSync(pidFile, String(watcher.pid)); watcher.unref();
  console.log(`Closes itself after ${idle} min with no changes (--idle 0 keeps it open).`);
}
function project(name) {
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(name || '')) fail('Use a project slug such as my-edit.');
  const dir = path.join(root, 'projects', name);
  if (!fs.existsSync(path.join(dir, 'plan.md'))) fail(`Missing plan.md: ${name}`);
  return dir;
}
function writable(file) {
  const absolute = path.resolve(file);
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) fail('Outputs must stay inside video-editor.');
  if (/^(inbox|library)([/\\]|$)/i.test(relative)) fail('Originals in inbox and reusable library assets are read-only to helpers.');
  if (fs.existsSync(absolute)) fail(`Refusing to overwrite: ${absolute}`);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  return absolute;
}
function probe(file) {
  const data = JSON.parse(run(ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path.resolve(file)], root, true));
  const video = data.streams.find(s => s.codec_type === 'video');
  const rate = video?.avg_frame_rate?.split('/').map(Number);
  return { file: path.resolve(file), duration: Number(data.format.duration), width: video?.width ?? null,
    height: video?.height ?? null, fps: rate?.[1] ? rate[0] / rate[1] : null,
    videoCodec: video?.codec_name ?? null, pixelFormat: video?.pix_fmt ?? null,
    hasAudio: data.streams.some(s => s.codec_type === 'audio'),
    audioCodec: data.streams.find(s => s.codec_type === 'audio')?.codec_name ?? null,
    bytes: Number(data.format.size) };
}
function spec(dir) {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const get = name => Number(html.match(new RegExp(`data-${name}="([0-9.]+)"`))?.[1]);
  const result = { duration: get('duration'), width: get('width'), height: get('height'), fps: get('fps') };
  if (!(result.duration > 0) || result.width !== 1080 || result.height !== 1920 || result.fps !== 30) fail('Composition must declare a positive duration and 1080x1920 at 30fps.');
  const plan = fs.readFileSync(path.join(dir, 'plan.md'), 'utf8');
  if (/\bTODO\b/.test(plan)) fail('Fill in plan.md before checks, frame review, or rendering.');
  const planned = Number(plan.match(/target length:\s*([0-9.]+)/i)?.[1]);
  if (!planned || Math.abs(planned - result.duration) > 0.001) fail('plan.md target length must match index.html data-duration.');
  return result;
}
function requiredTimes(dir) {
  const { duration } = spec(dir);
  const plan = fs.readFileSync(path.join(dir, 'plan.md'), 'utf8');
  const line = plan.match(/^- Punchline moments:\s*(.*)$/im)?.[1];
  if (!line) fail('Add "- Punchline moments: 4.25, 8.4" (or none) to plan.md.');
  const punches = /^none\b/i.test(line) ? [] : line.split(',').map(t => Number(t.trim()));
  if (punches.some(t => !Number.isFinite(t) || t < 0 || t >= duration)) fail('Punchline moments must be comma-separated seconds inside the video.');
  return [...new Set([0, ...punches, Number((duration - 1 / 30).toFixed(6))])].sort((a, b) => a - b);
}
function fingerprint(dir) {
  const hash = createHash('sha256');
  function add(file) {
    if (!fs.existsSync(file)) return;
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) fail('Use copied assets; symbolic links are not supported by the review fingerprint.');
    if (stat.isDirectory()) { for (const name of fs.readdirSync(file).sort()) add(path.join(file, name)); }
    else { hash.update(path.relative(dir, file)); hash.update(fs.readFileSync(file)); }
  }
  for (const name of ['plan.md', 'index.html', 'index.motion.json', 'hyperframes.json', 'compositions', 'assets']) add(path.join(dir, name));
  return hash.digest('hex');
}
function check(dir) {
  spec(dir);
  const result = spawnSync(process.execPath, [cli, 'check', '--json', '--safe-zone', 'tiktok'], {
    cwd:dir, env:{...process.env,PWD:dir,HYPERFRAMES_PLUGIN_CWD:dir}, windowsHide:true, encoding:'utf8', maxBuffer:32*1024*1024,
  });
  if (result.error) throw result.error;
  let report;
  try { report = JSON.parse(result.stdout); }
  catch { fail(result.stderr || result.stdout || 'HyperFrames check produced no JSON.'); }
  save(path.join(dir, 'check.json'), report);
  if (result.status !== 0 || !report.ok || report.browserSkipped) fail(`HyperFrames check did not pass its browser audits; inspect ${path.join(dir, 'check.json')}.`);
  console.log(`HyperFrames check passed: ${path.basename(dir)}`);
}

try {
  if (command === 'new-project') {
    const name = args[0];
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(name || '')) fail('Usage: new-project <lowercase-name>');
    const dir = path.join(root, 'projects', name);
    if (fs.existsSync(dir)) fail(`Project already exists: ${name}`);
    fs.cpSync(path.join(root, 'projects/_template'), dir, { recursive: true });
    fs.mkdirSync(path.join(root, 'inbox', name), { recursive: true });
    for (const [source, target] of [['library/gsap.min.js', 'assets/gsap.min.js'], ['library/fonts/Inter-700.woff2', 'assets/fonts/Inter-700.woff2'], ['library/fonts/OFL.txt', 'assets/fonts/OFL.txt'], ['library/meme-captions.css', 'assets/meme-captions.css']]) {
      fs.mkdirSync(path.dirname(path.join(dir, target)), { recursive: true });
      fs.copyFileSync(path.join(root, source), path.join(dir, target));
    }
    fs.copyFileSync(path.join(root, 'hyperframes.json'), path.join(dir, 'hyperframes.json'));
    save(path.join(dir, 'meta.json'), { id: randomUUID(), name });
    console.log(`Created projects/${name} and inbox/${name}. Fill in projects/${name}/plan.md first.`);
  } else if (command === 'probe') {
    if (!args[0]) fail('Usage: probe <file>');
    console.log(JSON.stringify(probe(args[0]), null, 2));
  } else if (command === 'cut') {
    if (args.length !== 4) fail('Usage: cut <in> <start-seconds> <end-seconds> <out>');
    const [input, startText, endText, output] = args;
    const start = Number(startText), end = Number(endText), info = probe(input);
    if (!info.videoCodec || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > info.duration + 1 / 30) fail('Invalid cut range or missing video stream.');
    run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-n', '-i', path.resolve(input), '-ss', start, '-t', end - start,
      '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-r', '30', '-g', '30', '-keyint_min', '30', '-fps_mode', 'cfr',
      '-c:a', 'aac', '-ar', '48000', '-movflags', '+faststart', writable(output)]);
    console.log(JSON.stringify(probe(output), null, 2));
  } else if (command === 'frames') {
    const dir = project(args[0]), needed = requiredTimes(dir);
    const extra = args[1] ? args[1].split(',').map(Number) : [];
    const duration = spec(dir).duration;
    const times = [...new Set([...needed, ...extra])].sort((a, b) => a - b);
    if (times.some(t => !Number.isFinite(t) || t < 0 || t >= duration)) fail('Frame times must be seconds inside the video.');
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    const report = JSON.parse(hf(['snapshot', '--at', times.join(','), '--no-end', '--keep', '--output', path.join(dir, 'frames'), '--json'], dir, true));
    if (!report.ok || !report.frames?.length) fail('Snapshot failed to produce frames.');
    save(path.join(dir, 'frames/capture.json'), { fingerprint: fingerprint(dir), times, requiredTimes: needed, report });
    console.log(`View ALL PNGs in ${path.join(dir, 'frames')} before running reviewed ${args[0]}.`);
    console.log(report.frames.map(f => f.path).join('\n'));
  } else if (command === 'reviewed') {
    const dir = project(args[0]), capture = json(path.join(dir, 'frames/capture.json'));
    if (capture.fingerprint !== fingerprint(dir)) fail('Project changed. Export and view fresh frames first.');
    for (const frame of capture.report.frames) if (!fs.existsSync(frame.path)) fail(`Missing frame: ${frame.path}`);
    save(path.join(dir, 'frames/review.json'), { fingerprint: capture.fingerprint, viewedAt: new Date().toISOString(), times: capture.times });
    console.log('Visual review recorded. This attests that you actually opened the stills; it is not an automated visual check.');
  } else if (command === 'render') {
    const dir = project(args[0]), settings = spec(dir), required = requiredTimes(dir);
    const review = json(path.join(dir, 'frames/review.json'));
    if (review.fingerprint !== fingerprint(dir) || required.some(t => !review.times.includes(t))) fail('Fresh visual frame review is required. Run frames, VIEW the stills, then reviewed.');
    check(dir);
    const output = path.join(root, 'out', `${args[0]}.mp4`);
    const wi = args.indexOf('--workers'), workers = wi > 0 ? Math.max(1, Math.min(8, Math.floor(+args[wi + 1]) || 2)) : 2;   // each worker is a Chrome (~256 MB)
    hf(['render', '--format', 'mp4', '--fps', '30', '--quality', 'delivery', '--workers', String(workers), '--output', output], dir);
    const info = probe(output);
    if (info.width !== 1080 || info.height !== 1920 || info.fps !== 30 || info.videoCodec !== 'h264' || info.pixelFormat !== 'yuv420p' || !info.bytes || Math.abs(info.duration - settings.duration) > 0.1) fail('Encoded output does not match the delivery contract.');
    const decoded = path.join(dir, 'frames/rendered');
    fs.mkdirSync(decoded, { recursive: true });
    for (const time of required) run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', time, '-i', output, '-frames:v', '1', '-update', '1', path.join(decoded, `at-${time}s.png`)]);
    save(path.join(root, 'out', `${args[0]}.report.json`), { ...info, fingerprint: fingerprint(dir), verifiedAt: new Date().toISOString() });
    console.log(`\nVERIFIED: ${info.duration.toFixed(3)}s | ${info.width}x${info.height} | ${info.fps}fps | ${info.videoCodec} | ${(info.bytes / 1048576).toFixed(2)} MiB\n${output}`);
  } else if (['lint', 'check', 'preview'].includes(command)) {
    const dir = project(args[0]);
    if (command === 'check') check(dir);
    else if (command === 'preview') preview(dir, args[0], args.slice(1));
    else hf(['lint', '--json'], dir);
  } else if (command === 'doctor') {
    hf(['doctor', '--json']);
  } else if (command === 'hf') {
    const dir = args[0] === '.' ? root : project(args[0]);
    hf(args.slice(1), dir);
  } else if (command === 'skill') {
    // Repo-local shortcut scripts: skills/<name>/run.mjs (see skills/README.md).
    const script = path.join(root, 'skills', args[0] || '', 'run.mjs');
    if (!args[0] || !fs.existsSync(script)) fail(`Usage: skill <name> [args]. Available: ${fs.readdirSync(path.join(root, 'skills')).filter(n => fs.existsSync(path.join(root, 'skills', n, 'run.mjs'))).join(', ')}`);
    const result = spawnSync(process.execPath, [script, ...args.slice(1)], { cwd: process.cwd(), env: { ...process.env, HF_CLI: cli, HF_ROOT: root }, stdio: 'inherit', windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } else {
    console.log('Usage: ./edit <new-project|probe|cut|frames|reviewed|render|lint|check|preview|doctor|hf|skill> ...');
    if (command) process.exitCode = 1;
  }
} catch (error) { console.error(error.message); process.exitCode = 1; }
