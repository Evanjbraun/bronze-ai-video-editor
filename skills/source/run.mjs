// skill source find "<query>" [--n 8]
// skill source get <url|id> --to <dir> [--name n] [--audio] [--h 1080]
// skill source scan <file> [--from s] [--to s] [--tiles 48] [--crop W:H:X:Y] [--w 240] [--out dir]
// skill source lines <url|id|file.vtt> "<phrase>" [--to dir]
// skill source sprite <gif|video> <out.png> [--every 2] [--size 128]
import fs from 'node:fs';
import path from 'node:path';
import { flags, run, die, probe, ffOk, drawtext, FFPROBE, ROOT, round } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['audio']);
const [cmd, a1, a2] = pos;
const YTDLP = [process.env.YTDLP, path.join(ROOT, '.tools', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp')].find(p => p && fs.existsSync(p)) || die('yt-dlp missing: run setup (setup.ps1 or setup.sh), or set YTDLP to its path');
const yt = args => run(YTDLP, ['--no-warnings', '--no-playlist', ...args]);
const out = d => { fs.mkdirSync(d, { recursive: true }); return d; };

if (cmd === 'find') {
  if (!a1) die('Usage: source find "<query>" [--n 8]');
  const r = yt(['--flat-playlist', '--print', '%(id)s | %(duration_string)s | %(channel)s | %(title)s', `ytsearch${opt.n || 8}:${a1}`]);
  if (r.status) die(r.stderr); console.log(r.stdout.trim());
} else if (cmd === 'get') {
  if (!a1 || !opt.to) die('Usage: source get <url|id> --to <dir> [--name n] [--audio] [--h 1080]');
  const url = /^[\w-]{11}$/.test(a1) ? `https://www.youtube.com/watch?v=${a1}` : a1, h = opt.h || 1080;
  const dir = path.resolve(opt.to, String(opt.name || a1.replace(/.*[=/]/, '')));
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) die(`${dir} is not empty: downloads go in a new folder.`);
  out(dir);
  const v = yt(['--retries', '5', '--fragment-retries', '5', '-f', `bv*[height<=${h}][ext=mp4]/bv*[height<=${h}]/b[height<=${h}]`, '--no-simulate',
    '-O', '%(id)s\t%(channel)s\t%(title)s\t%(webpage_url)s', '-O', 'after_move:%(filepath)s', '-o', path.join(dir, '%(id)s.%(ext)s'), url]);
  if (v.status) die(`yt-dlp failed:\n${v.stderr.trim().split('\n').slice(-3).join('\n')}`);
  const [info, file] = v.stdout.trim().split(/\r?\n/), [id, channel, title, page] = info.split('\t');
  let media = file;
  if (opt.audio) { // separate audio-only fetch: a 403 on the merged format is common
    const au = yt(['--retries', '5', '-f', 'ba[ext=m4a]/ba', '--no-simulate', '-O', 'after_move:%(filepath)s', '-o', path.join(dir, '%(id)s.audio.%(ext)s'), url]);
    if (au.status) die(`audio fetch failed:\n${au.stderr.trim().split('\n').slice(-3).join('\n')}`);
    media = path.join(dir, `${id}.av.mp4`);
    ffOk(['-i', file, '-i', au.stdout.trim(), '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', media]);
  }
  fs.writeFileSync(path.join(dir, 'source.json'), JSON.stringify({ id, channel, title, url: page, file: media, fetched: new Date().toISOString() }, null, 1));
  const p = probe(media);
  console.log(`${media}\n${channel} · ${title}\n${p.duration}s ${p.width}x${p.height} ${p.fps}fps ${p.audio ?? 'no audio'}`);
} else if (cmd === 'scan') {
  if (!a1) die('Usage: source scan <file> [--from s] [--to s] [--tiles 48] [--crop W:H:X:Y] [--w 240] [--out dir]');
  const p = probe(a1), from = +(opt.from || 0), to = Math.min(+(opt.to || p.duration), p.duration), tiles = +(opt.tiles || 48);
  const every = Math.max((to - from) / tiles, 1 / 15), cols = 8, rows = Math.ceil(Math.min(tiles, Math.ceil((to - from) / every)) / cols);
  const dir = out(path.resolve(opt.out || path.join(ROOT, '.tmp', 'source')));
  const sheet = path.join(dir, `${path.parse(a1).name}-${from}-${round(to, 1)}${opt.crop ? '-crop' : ''}.png`);
  ffOk(['-ss', from, '-t', round(to - from, 3), '-i', a1, '-frames:v', 1, '-vf',
    `fps=${round(1 / every, 4)},${opt.crop ? `crop=${opt.crop},` : ''}scale=${opt.w || 240}:-2,${drawtext(`%{pts\\:hms\\:${from}}`, { raw: true, size: 18 })},tile=${cols}x${rows}:padding=3:color=gray`, sheet]);
  console.log(`${sheet}\n${cols}x${rows} tiles, one every ${round(every, 3)} s, labels = source time. Narrow with --from/--to, then --crop to preview a plate.`);
} else if (cmd === 'lines') { // jump to a quote via captions instead of scanning frames
  if (!a1 || !a2) die('Usage: source lines <url|id|file.vtt> "<phrase>" [--to dir]');
  let vtt = a1;
  if (!/\.vtt$/i.test(a1)) {
    const url = /^[\w-]{11}$/.test(a1) ? `https://www.youtube.com/watch?v=${a1}` : a1;
    const dir = out(path.resolve(opt.to || path.join(ROOT, '.tmp', 'source', 'subs')));
    const r = yt(['--skip-download', '--write-subs', '--write-auto-subs', '--sub-langs', 'en.*,en', '--sub-format', 'vtt', '-o', path.join(dir, '%(id)s.%(ext)s'), url]);
    vtt = fs.readdirSync(dir).filter(f => f.endsWith('.vtt') && f.startsWith(url.replace(/.*[=/]/, ''))).map(f => path.join(dir, f))[0];
    if (!vtt) die(`No English captions found.${r.stderr ? '\n' + r.stderr.trim().split('\n').slice(-2).join('\n') : ''}`);
  }
  const sec = s => s.split(':').reduce((acc, x) => acc * 60 + +x, 0), norm = s => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cues = []; let cur = null;
  for (const line of fs.readFileSync(vtt, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^(\d[\d:.]+) --> (\d[\d:.]+)/);
    if (m) { cur = { a: sec(m[1]), b: sec(m[2]), text: '' }; cues.push(cur); continue; }
    if (cur && line.trim() && !/^(WEBVTT|Kind:|Language:|NOTE)/.test(line)) cur.text = norm(`${cur.text} ${line}`);
  }
  const want = norm(a2).split(' '), seen = new Set();
  const hits = cues.filter(c => want.every(w => c.text.includes(w)) && !seen.has(c.text) && seen.add(c.text));
  console.log(hits.length ? hits.map(c => `${round(c.a, 2)}-${round(c.b, 2)}  ${c.text}`).join('\n') : `No cue has all of: ${want.join(' ')}. Try fewer words.`);
  console.log(`(${vtt}; auto-captions run about 0.2-0.5 s early: confirm with scan --from)`);
} else if (cmd === 'sprite') {
  if (!a1 || !a2) die('Usage: source sprite <gif|video> <out.png> [--every 2] [--size 128]');
  const every = +(opt.every || 2), fps = probe(a1).fps || 30;
  const total = +run(FFPROBE, ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', a1]).stdout.trim();
  const n = Math.ceil(total / every), size = Math.min(+(opt.size || 128), Math.floor(16384 / n));
  ffOk(['-i', a1, '-frames:v', 1, '-update', 1, '-vf', `select='not(mod(n\\,${every}))',format=rgba,scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=black@0,tile=${n}x1`, a2]);
  const rate = round(fps / every, 3), T = 'T';
  console.log(`${a2}: ${n} frames of ${size}px at ${rate} fps (${round(n / rate, 3)} s loop)
CSS (tile T px): background-image:url(...); background-repeat:repeat-x; background-size:calc(${n} * ${T}px) ${T}px;
GSAP over D s: tl.fromTo(el, {backgroundPosition:'0px 0px'}, {backgroundPosition:\`-\${Math.round(D*${rate})*T}px 0px\`, duration:D, ease:\`steps(\${Math.round(D*${rate})})\`, immediateRender:false}, start)
(repeat-x wraps frame k to k mod ${n}; never animate a GIF with <img>: playback is not seekable.)`);
} else die('Usage: skill source find|get|lines|scan|sprite ... (see SKILL.md)');
