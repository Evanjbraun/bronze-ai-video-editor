// skill deliver <project> <destDir> [--force]
// After `render`: measure the MP4, copy MP4 + report.json to destDir, verify SHA-256, write a readable report.
import fs from 'node:fs';
import path from 'node:path';
import { flags, projectDir, measure, measureText, sha256, die, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['force']);
const [name, dest] = pos;
if (!name || !dest) die('Usage: skill deliver <project> <destDir> [--force]');
projectDir(name);
const mp4 = path.join(ROOT, 'out', `${name}.mp4`), rep = path.join(ROOT, 'out', `${name}.report.json`);
if (!fs.existsSync(mp4) || !fs.existsSync(rep)) die(`Missing ${mp4} or its report: run ./edit render ${name} first.`);
const m = measure(mp4), r = JSON.parse(fs.readFileSync(rep, 'utf8'));
const problems = [];
if (m.width !== 1080 || m.height !== 1920 || m.fps !== 30 || m.vcodec !== 'h264' || m.pix !== 'yuv420p') problems.push('format is not 1080x1920 30fps h264 yuv420p');
if (m.decodeErrors) problems.push(`${m.decodeErrors} decode errors`);
if (m.audio && (m.TP > -0.9 || m.flat > 0)) problems.push(`audio too hot (TP ${m.TP}, flat ${m.flat})`);
if (problems.length && !opt.force) die(`Not delivering: ${problems.join('; ')} (override with --force)`);

fs.mkdirSync(dest, { recursive: true });
const copies = [];
for (const src of [mp4, rep]) {
  const to = path.join(dest, path.basename(src));
  if (fs.existsSync(to) && !opt.force) die(`Exists: ${to} (use --force to replace)`);
  fs.copyFileSync(src, to); copies.push(to);
}
const hash = sha256(mp4);
if (sha256(copies[0]) !== hash) die('Copy hash mismatch!');
const report = path.join(dest, `${name}.render-report.md`);
fs.writeFileSync(report, `# ${name}: render report

Verified ${new Date().toISOString().slice(0, 10)} with the local HyperFrames engine (helper fingerprint ${r.fingerprint?.slice(0, 12)}).

| check | result |
| --- | --- |
| Duration | ${m.duration} s (${m.frames} frames) |
| Video | ${m.width}x${m.height}, ${m.fps} fps, ${m.vcodec} ${m.pix} |
| Audio | ${m.audio ?? 'none'} |
| Full decode | ${m.decodeErrors} errors |
| Loudness | ${m.I} LUFS integrated, LRA ${m.LRA} LU |
| Peaks | true peak ${m.TP} dBTP, flat factor ${m.flat}${m.flat > 0 ? ' (CLIPPING)' : ' (no clipping)'} |
| Size | ${m.bytes} bytes (${(m.bytes / 1048576).toFixed(2)} MiB) |
| SHA-256 | ${hash} |

Audio was measured, not listened to. Full notes: ${path.join(ROOT, 'projects', name, 'REVIEW.md')}
`);
console.log(measureText(m));
console.log(`\nDelivered (hash verified):\n  ${copies.join('\n  ')}\n  ${report}`);
