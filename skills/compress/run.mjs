// skill compress <dir|file>... --to <dir> [--short 1080] [--fps 30] [--force]
// Phone/camera clips -> edit-ready MP4: H.264 yuv420p SDR, keyframe every second, constant fps, AAC stereo, no location.
import fs from 'node:fs';
import path from 'node:path';
import { flags, run, die, round, FFMPEG, FFPROBE } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['force']);
if (!pos.length || typeof opt.to !== 'string') die('Usage: skill compress <dir|file>... --to <dir> [--short 1080] [--fps 30] [--force]');
const SHORT = +(opt.short || 1080), FPS = +(opt.fps || 30);
if (!(SHORT >= 2) || !(FPS > 0)) die('--short and --fps must be positive numbers.');
const EXT = /\.(mov|mp4|m4v|mkv|webm|avi|mts|3gp)$/i;
const files = pos.flatMap(p => {
  if (!fs.existsSync(p)) die(`Not found: ${p}`);
  return fs.statSync(p).isDirectory() ? fs.readdirSync(p).filter(f => EXT.test(f)).sort().map(f => path.join(p, f)) : [p];
}).map(f => path.resolve(f));
if (!files.length) die('No videos found.');
const out = path.resolve(opt.to);
const target = f => path.join(out, `${path.parse(f).name}.mp4`);
if (files.some(f => path.dirname(f).toLowerCase() === out.toLowerCase())) die('--to must be a different folder from the originals.');
const seen = new Map();
for (const f of files) {
  const key = target(f).toLowerCase();
  if (seen.has(key)) die(`${path.basename(seen.get(key))} and ${path.basename(f)} would both become ${path.basename(target(f))}: rename one.`);
  seen.set(key, f);
}
fs.mkdirSync(out, { recursive: true });
// Earlier runs into this folder: keep their entries, and never take another phone's IMG_0001 as done.
const reportFile = path.join(out, 'compress.json');
let prior = []; try { prior = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch { /* first run here */ }
const before = new Map(prior.filter(e => e.output).map(e => [e.output.toLowerCase(), e]));
const sameSource = (e, f) => e.from ? path.resolve(e.from) === f && e.inBytes === fs.statSync(f).size : e.source === path.basename(f);
if (!opt.force) for (const f of files) {
  const e = before.get(path.basename(target(f)).toLowerCase());
  if (e && fs.existsSync(target(f)) && !sameSource(e, f)) die(`${path.basename(target(f))} in ${out} came from a different ${e.source}: rename ${f} or use --force.`);
}

function inspect(file) {
  const r = run(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]);
  if (r.status) return null;
  const d = JSON.parse(r.stdout), v = d.streams.find(s => s.codec_type === 'video'), tags = d.format.tags || {};
  if (!v) return null;
  const turn = Math.abs(v.side_data_list?.find(s => s.rotation !== undefined)?.rotation || 0) % 180 === 90;
  const [n, den] = (v.avg_frame_rate || '0/1').split('/').map(Number);
  return {
    duration: round(d.format.duration, 2), width: turn ? v.height : v.width, height: turn ? v.width : v.height,
    fps: den ? round(n / den, 2) : null, codec: v.codec_name, transfer: v.color_transfer || null,
    hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer), audio: d.streams.some(s => s.codec_type === 'audio'),
    captured: tags['com.apple.quicktime.creationdate'] || tags.creation_time || null, bytes: +d.format.size,
  };
}

const even = x => `trunc(${x}/2)*2`;
const scale = `scale=w='if(lte(iw,ih),${even(`min(iw,${SHORT})`)},-2)':h='if(lte(iw,ih),-2,${even(`min(ih,${SHORT})`)})'`;
const toSDR = t => `zscale=tin=${t}:pin=bt2020:min=bt2020nc:t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv`;
const mb = b => round(b / 1048576, 1);

const report = [];
console.log(`${files.length} videos -> ${out}`);
for (const [i, f] of files.entries()) {
  const src = inspect(f), dest = target(f), name = path.basename(f), tag = `[${i + 1}/${files.length}] ${name}`;
  if (!src) { console.log(`${tag}: not a readable video, skipped`); report.push({ source: name, error: 'not a readable video' }); continue; }
  const entry = { source: name, from: f, inBytes: src.bytes, output: path.basename(dest), captured: src.captured, duration: src.duration,
    in: `${src.width}x${src.height} ${src.codec} ${src.fps} fps${src.hdr ? ` HDR ${src.transfer}` : ''}`, inMB: mb(src.bytes) };
  if (fs.existsSync(dest) && !opt.force) {
    const done = inspect(dest);
    console.log(`${tag}: already done, skipped`);
    report.push({ ...entry, out: done && `${done.width}x${done.height}`, outMB: done && mb(done.bytes), skipped: true });
    continue;
  }
  const chain = [`fps=${FPS}`, scale, ...(src.hdr ? [toSDR(src.transfer)] : []), 'format=yuv420p'].join(',');
  const part = `${dest}.part`, t0 = Date.now();
  const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-map', '0:v:0', '-map', '0:a:0?', '-vf', chain,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-g', FPS, '-keyint_min', FPS,
    ...(src.hdr ? ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'] : []),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-map_metadata', '-1', '-map_metadata:s:v', '-1', '-map_metadata:s:a', '-1', '-map_chapters', '-1',
    ...(isFinite(new Date(src.captured)) ? ['-metadata', `creation_time=${new Date(src.captured).toISOString()}`] : []),
    '-movflags', '+faststart', '-f', 'mp4', part]);
  if (r.status) { fs.rmSync(part, { force: true }); console.log(`${tag}: FAILED\n${r.stderr.trim().split('\n').slice(-3).join('\n')}`); report.push({ ...entry, error: 'ffmpeg failed' }); continue; }
  fs.renameSync(part, dest);
  const done = inspect(dest);
  report.push({ ...entry, out: `${done.width}x${done.height}`, outMB: mb(done.bytes) });
  console.log(`${tag}: ${entry.in}, ${entry.inMB} MB -> ${done.width}x${done.height}, ${mb(done.bytes)} MB (${round((Date.now() - t0) / 1000, 1)} s)`);
}

const now = new Set(report.filter(e => e.output).map(e => e.output.toLowerCase()));
fs.writeFileSync(reportFile, JSON.stringify([...prior.filter(e => !now.has((e.output || '').toLowerCase()) && !(e.error && report.some(r => r.source === e.source))), ...report], null, 2));
const ok = report.filter(e => !e.error), failed = report.length - ok.length;
const sum = k => round(ok.reduce((s, e) => s + (e[k] || 0), 0), 1);
console.log(`Done: ${ok.length} ready, ${failed} failed. ${sum('inMB')} MB -> ${sum('outMB')} MB. Report: ${path.join(out, 'compress.json')}`);
if (failed) process.exit(1);
