// skill draft <project> [--scale 540] [--out file]
// A seconds-fast, low-res draft straight from index.html with FFmpeg (no browser): every timed video at its
// start, trim and length, the audio with its volume and fades, flap-title text in its window, a fade to black,
// and a burned-in timecode so notes can say "at 5.6 s". HTML graphics beyond that are not drawn: use the live
// preview (./edit preview <p>) for those. For quick timing and sync checks, not delivery.
import fs from 'node:fs';
import path from 'node:path';
import { flags, run, die, round, projectDir, FFMPEG, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2));
const name = pos[0], dir = projectDir(name), t0 = Date.now();
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const attr = (tag, a) => tag.match(new RegExp(`\\s${a}="([^"]*)"`))?.[1] ?? tag.match(new RegExp(`\\s${a}='([^']*)'`))?.[1];
const root = html.match(/<div[^>]*data-composition-id="main"[^>]*>/)?.[0];
if (!root) die('No main composition in index.html.');
const DUR = +attr(root, 'data-duration'), W0 = +attr(root, 'data-width'), H0 = +attr(root, 'data-height');
const W = Math.round(+(opt.scale || 540) / 2) * 2, H = Math.round((W * H0) / W0 / 2) * 2, k = W / W0;
const file = src => path.resolve(dir, src);

const videos = [...html.matchAll(/<video\b[^>]*>/g)].map(m => m[0]).filter(t => attr(t, 'data-start') != null && attr(t, 'src'))
  .map(t => ({ src: file(attr(t, 'src')), start: +attr(t, 'data-start'), dur: +attr(t, 'data-duration'), in: +(attr(t, 'data-media-start') || 0), audio: attr(t, 'data-has-audio') === 'true' }));
const audios = [...html.matchAll(/<audio\b[^>]*>/g)].map(m => m[0]).filter(t => attr(t, 'src'))
  .map(t => ({ src: file(attr(t, 'src')), start: +(attr(t, 'data-start') || 0), dur: +(attr(t, 'data-duration') || DUR), in: +(attr(t, 'data-media-start') || 0),
    vol: +(attr(t, 'data-volume') || 1), fin: +(attr(t, 'data-fade-in') || 0), fout: +(attr(t, 'data-fade-out') || 0) }));
const titles = [...html.matchAll(/<div\b[^>]*data-variable-values=[^>]*>/g)].map(m => m[0]).map(t => {
  let v = {}; try { v = JSON.parse(attr(t, 'data-variable-values')); } catch { /* not JSON */ }
  return v.text ? { text: String(v.text).toUpperCase(), start: +attr(t, 'data-start'), dur: +attr(t, 'data-duration'), y: v.y ?? 50, size: v.size ?? 150, color: v.color || '#D80000' } : null;
}).filter(Boolean);
const fadeTag = html.match(/<div\b[^>]*id="fade"[^>]*>/)?.[0];
if (!videos.length) die('No timed <video> clips in index.html.');
for (const m of [...videos, ...audios]) if (!fs.existsSync(m.src)) die(`Missing media: ${m.src}`);

const args = ['-hide_banner', '-loglevel', 'error', '-y'], graph = [];
for (const v of videos) args.push('-ss', v.in, '-t', v.dur, '-i', v.src);
for (const a of audios) args.push('-ss', a.in, '-t', a.dur, '-i', a.src);
graph.push(`color=black:s=${W}x${H}:r=30:d=${DUR}[base]`);
videos.forEach((v, i) => graph.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,setpts=PTS-STARTPTS+${v.start}/TB[v${i}]`));
let last = 'base';
videos.forEach((v, i) => { graph.push(`[${last}][v${i}]overlay=eof_action=pass:enable='between(t,${v.start},${round(v.start + v.dur, 3)})'[o${i}]`); last = `o${i}`; });
const ui = ['C:/Windows/Fonts/arialbd.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'].find(f => fs.existsSync(f));
const ff = f => f.replace(/\\/g, '/').replace(':', '\\:');
const post = [];
for (const t of titles) post.push(`drawtext=${ui ? `fontfile='${ff(ui)}':` : ''}expansion=none:text='${t.text.replace(/[':\\]/g, '')}':fontsize=${Math.round(t.size * k)}:fontcolor=${t.color}:x=(w-text_w)/2:y=h*${t.y / 100}-text_h/2:enable='between(t,${t.start},${round(t.start + t.dur, 3)})'`);
if (fadeTag) post.push(`fade=t=out:st=${+attr(fadeTag, 'data-start')}:d=${+attr(fadeTag, 'data-duration')}`);
post.push(`drawtext=${ui ? `fontfile='${ff(ui)}':` : ''}text='%{pts\\:hms}  f%{n}':fontsize=${Math.round(H / 48)}:fontcolor=white:box=1:boxcolor=black@0.55:x=10:y=10`);
graph.push(`[${last}]${post.join(',')}[vout]`);

const audioIn = [...audios.map((a, j) => ({ ...a, idx: videos.length + j })), ...videos.map((v, i) => ({ ...v, idx: i, vol: 1, fin: 0, fout: 0 })).filter(v => v.audio)];
audioIn.forEach((a, j) => {
  const fx = [`volume=${a.vol}`, a.fin ? `afade=t=in:d=${a.fin}` : null, a.fout ? `afade=t=out:st=${round(a.dur - a.fout, 3)}:d=${a.fout}` : null,
    `adelay=${Math.round(a.start * 1000)}:all=1`].filter(Boolean).join(',');
  graph.push(`[${a.idx}:a]aresample=48000,${fx}[a${j}]`);
});
if (audioIn.length) graph.push(`${audioIn.map((_, j) => `[a${j}]`).join('')}amix=inputs=${audioIn.length}:normalize=0:duration=longest,atrim=0:${DUR}[aout]`);

const out = path.resolve(opt.out || path.join(ROOT, 'out', `${name}-draft.mp4`));
fs.mkdirSync(path.dirname(out), { recursive: true });
const r = run(FFMPEG, [...args, '-filter_complex', graph.join(';'), '-map', '[vout]', ...(audioIn.length ? ['-map', '[aout]', '-c:a', 'aac', '-b:a', '128k'] : []),
  '-t', DUR, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
if (r.status) die(`Draft failed:\n${r.stderr.trim().split('\n').slice(-6).join('\n')}`);
console.log(`Draft (${W}x${H}, ${videos.length} clips, ${audioIn.length} audio, ${titles.length} title${titles.length === 1 ? '' : 's'}${fadeTag ? ', fade' : ''}) in ${round((Date.now() - t0) / 1000, 1)} s: ${out}`);
console.log('Footage, audio, title text and fades only: other HTML graphics and camera moves show in the live preview.');
