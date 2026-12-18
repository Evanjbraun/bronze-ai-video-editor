// skill wrap <project> [--web-mb 8] [--preview 0-6] [--keep]   -> pack a finished project into archive/<project>/ and clean up
// skill wrap restore <project>                    -> unpack it back into projects/, inbox/ and out/
import fs from 'node:fs';
import path from 'node:path';
import { flags, run, die, round, probe, sha256, guard, cleanup, FFMPEG, FFPROBE, ROOT } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['keep']);
const restore = pos[0] === 'restore', name = restore ? pos[1] : pos[0];
if (!/^[a-z0-9][a-z0-9_-]*$/.test(name || '')) die('Usage: skill wrap <project> [--web-mb 9.5] [--keep] | skill wrap restore <project>');
const TAR = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar'; // bsdtar: writes zip
const rel = p => path.relative(ROOT, p).replace(/\\/g, '/');
const box = path.join(ROOT, 'archive', name);
const zips = { project: path.join(box, `${name}-project.zip`), work: path.join(box, `${name}-work.zip`) };
const tar = args => { const r = run(TAR, args, { cwd: ROOT }); if (r.status) die(`tar failed: ${r.stderr.trim()}`); return r.stdout; };
const entries = zip => tar(['-tf', zip]).split(/\r?\n/).filter(l => l && !l.endsWith('/'));
const mb = p => round(fs.statSync(p).size / 1e6, 1);   // decimal MB, as GitHub counts its 10 MB limit

if (restore) {
  for (const z of Object.values(zips)) if (!fs.existsSync(z)) die(`Missing ${rel(z)}`);
  // Review sheets under .tmp stay in the zip for reference; restoring needs only the project, inbox and report.
  const clash = [...entries(zips.project), ...entries(zips.work)].filter(e => !e.startsWith('.tmp/')).map(e => e.split('/').slice(0, 2).join('/'))
    .filter((v, i, a) => a.indexOf(v) === i).filter(p => fs.existsSync(path.join(ROOT, p)));
  if (clash.length) die(`Already there, not overwriting: ${clash.join(', ')}`);
  tar(['-xf', zips.project]); tar(['-xf', zips.work, '--exclude', '.tmp/*']);
  console.log(`Restored projects/${name}, inbox/${name} and its work files. Edit, then finish and wrap again.`);
  process.exit(0);
}

// 1. Finished means rendered. Nothing may be running.
const outMp4 = path.join(ROOT, 'out', `${name}.mp4`), finalMp4 = path.join(box, `${name}.mp4`);
if (!fs.existsSync(path.join(ROOT, 'projects', name))) die(`No project: ${name}`);
if (!fs.existsSync(outMp4) && !fs.existsSync(finalMp4)) die(`Not rendered yet: run ./edit skill finish ship ${name} first.`);
guard({ needGB: 0, quiet: true });
fs.mkdirSync(box, { recursive: true });
if (!fs.existsSync(finalMp4) || (fs.existsSync(outMp4) && sha256(outMp4) !== sha256(finalMp4))) {
  fs.copyFileSync(outMp4, finalMp4);
  if (sha256(outMp4) !== sha256(finalMp4)) die('Copy of the final video does not match: stopped before touching anything.');
}

// 2. Small copies for the web, each under --web-mb (GitHub takes video up to 10 MB on free plans):
//    MP4 (H.264) plays everywhere; WebM (VP9 + Opus) looks better at the same size. Two-pass, retried smaller if over.
const webMp4 = path.join(box, `${name}-web.mp4`), webWebm = path.join(box, `${name}-web.webm`), limit = +(opt['web-mb'] || 8);
const src = probe(finalMp4);
const srcKbps = Math.floor((src.bytes * 8) / 1000 / src.duration);
const scale = "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))'";
const isFresh = f => fs.existsSync(f) && fs.statSync(f).mtimeMs > fs.statSync(finalMp4).mtimeMs && mb(f) <= limit
  && Math.abs((run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout.trim() || 0) - src.duration) < 0.2;   // a cut-short copy is rebuilt
for (const [out, video, audio] of [
  [webMp4, ['-c:v', 'libx264', '-preset', 'slow'], ['-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart']],
  [webWebm, ['-c:v', 'libvpx-vp9', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2'], ['-c:a', 'libopus', '-b:a', '128k']],
]) {
  const start = Math.min(Math.floor((limit * 8000 * 0.94) / src.duration) - 128, srcKbps, 8000);
  if (start < 150) die(`${src.duration} s is too long for a web copy under ${limit} MB: pass a bigger --web-mb.`);
  for (let kbps = start, tries = isFresh(out) ? 3 : 0; tries < 3; tries++, kbps = Math.floor(kbps * 0.85)) {
    const log = path.join(ROOT, '.tmp', `wrap-${name}`);
    const common = ['-hide_banner', '-loglevel', 'error', '-y', '-i', finalMp4, '-vf', scale, ...video, '-b:v', `${kbps}k`, '-pix_fmt', 'yuv420p', '-passlogfile', log];
    const p1 = run(FFMPEG, [...common, '-pass', '1', '-an', '-f', 'null', '-']);
    const p2 = p1.status ? p1 : run(FFMPEG, [...common, '-pass', '2', ...audio, out]);
    for (const f of fs.readdirSync(path.join(ROOT, '.tmp')).filter(f => f.startsWith(`wrap-${name}`))) fs.rmSync(path.join(ROOT, '.tmp', f), { force: true });
    if (p2.status) die(`Web copy failed (${path.basename(out)}): ${p2.stderr.trim()}`);
    if (mb(out) <= limit) break;
  }
  if (mb(out) > limit) console.warn(`${path.basename(out)} is ${mb(out)} MB, still over --web-mb ${limit}.`);
}
// A silent looping preview for a README, which shows images from the repo inline but not videos: --preview a-b.
const preview = path.join(box, `${name}-preview.webp`), [pa, pb] = String(opt.preview || '0-6').split('-').map(Number);
if (!(fs.existsSync(preview) && fs.statSync(preview).mtimeMs > fs.statSync(finalMp4).mtimeMs) || opt.preview) {
  const r = run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', pa, '-t', pb - pa, '-i', finalMp4, '-an',
    '-vf', "fps=12,scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,640)':flags=lanczos", '-c:v', 'libwebp_anim', '-q:v', '70', '-loop', '0', preview]);
  if (r.status) die(`Preview failed: ${r.stderr.trim()}`);
}

// 3. Zip the source (enough to re-render) and the work files (originals, review sheets).
// Left out, because one command rebuilds them: the final render (already in the archive), clips that
// skill compress made from originals that are zipped, copies identical to the project's assets, and
// bulk snapshot frames (finish pre makes them again). Review contact sheets and required stills stay.
const walk = p => { const a = path.join(ROOT, p); if (!fs.existsSync(a)) return []; return fs.statSync(a).isDirectory() ? fs.readdirSync(a).flatMap(f => walk(`${p}/${f}`)) : [p]; };
const proj = `projects/${name}`, inbox = `inbox/${name}`;
const mine = dir => { const f = path.join(ROOT, dir, dir.endsWith('intake') ? 'intake.json' : 'inputs.json'); return fs.existsSync(f) && new RegExp(`[\\\\/"]+(inbox|projects)[\\\\/]+${name}[\\\\/]+`).test(fs.readFileSync(f, 'utf8')); };
const scratch = ['.tmp/intake', '.tmp/grade'].filter(mine);
const projectFiles = walk(proj).filter(f => !f.startsWith(`${proj}/frames/`));
const assetHash = new Map(projectFiles.filter(f => f.startsWith(`${proj}/assets/`)).map(f => [`${fs.statSync(path.join(ROOT, f)).size}:${sha256(path.join(ROOT, f))}`, f]));
const inboxFiles = walk(inbox);
const compressed = new Set();
try { // left out only when its original, a different file, is zipped (PXL_1.mp4 converts to PXL_1.mp4)
  for (const e of JSON.parse(fs.readFileSync(path.join(ROOT, inbox, 'compress.json'), 'utf8'))) {
    const out = `${inbox}/${e.output}`;
    if (e.output && inboxFiles.some(f => f !== out && path.basename(f) === e.source)) compressed.add(out);
  }
} catch { /* no compress report: keep everything */ }
const left = [];
const workFiles = [
  ...inboxFiles.filter(f => {
    if (compressed.has(f)) return left.push(f), false;
    const size = fs.statSync(path.join(ROOT, f)).size;
    if (size > 1048576 && assetHash.has(`${size}:${sha256(path.join(ROOT, f))}`)) return left.push(f), false;
    return true;
  }),
  ...walk(`${proj}/frames`).filter(f => /\/frames\/[^/]+\.(png|json)$|\/frames\/review\/[^/]+\.(jpg|json)$/.test(f)),
  ...walk(`.tmp/review-pack/${name}`), ...scratch.flatMap(walk), ...walk(`out/${name}.report.json`),
];
const odd = process.platform === 'win32' && [...projectFiles, ...workFiles].find(f => /[^\x20-\x7e]/.test(f));
if (odd) die(`Windows' zip tool can't store this name: ${odd}\nRename it with plain letters, digits and punctuation (no accents or curly quotes), then run wrap again.`);
const listFile = path.join(ROOT, '.tmp', `wrap-${name}-list.txt`);
for (const [zip, files] of [[zips.project, projectFiles], [zips.work, workFiles]]) {
  fs.rmSync(zip, { force: true });
  fs.writeFileSync(listFile, files.join('\n') + '\n');
  tar(['-a', '-cf', zip, '-T', listFile]);
  const got = new Set(entries(zip)), missing = files.filter(f => !got.has(f));
  if (missing.length) die(`${rel(zip)} is missing ${missing.length} of ${files.length} files (${missing[0]}): stopped before deleting anything.`);
}
fs.rmSync(listFile, { force: true });
const work = [inbox, `.tmp/review-pack/${name}`, ...scratch, `out/${name}.report.json`].filter(p => fs.existsSync(path.join(ROOT, p)));

// 4. Lessons stub, manifest.
const lessons = path.join(box, 'LESSONS.md');
if (!fs.existsSync(lessons)) fs.writeFileSync(lessons, `# Lessons: ${name}\n\n## What slowed the edit\n\n- \n\n## Tool fixes made\n\n- \n\n## Ideas for next time\n\n- \n`);
const v = probe(finalMp4), w = probe(webMp4), wm = probe(webWebm);
fs.writeFileSync(path.join(box, 'README.md'), `# ${name}

Packed by \`skill wrap\` on ${new Date().toISOString().slice(0, 10)}.

| file | what | size |
| --- | --- | --- |
| ${name}.mp4 | final video, ${v.width}x${v.height}, ${v.duration} s, ${v.fps} fps | ${mb(finalMp4)} MB |
| ${name}-web.mp4 | web copy, H.264: plays anywhere, ${w.width}x${w.height} | ${mb(webMp4)} MB |
| ${name}-web.webm | web copy, VP9: sharper at the same size; upload it to a GitHub README | ${mb(webWebm)} MB |
| ${name}-preview.webp | silent looping preview (${pa}-${pb} s) that a README shows inline from the repo | ${mb(preview)} MB |
| ${name}-project.zip | projects/${name}: everything needed to re-render | ${mb(zips.project)} MB |
| ${name}-work.zip | original footage, review contact sheets, required stills, render report | ${mb(zips.work)} MB |
| LESSONS.md | what to improve in the tool | |

Left out because one command rebuilds them: the snapshot frames (\`./edit skill finish pre ${name}\`)${left.length ? ` and ${left.length} converted or duplicate clips (\`./edit skill compress\` on the originals; graded clips are in the project's assets)` : ''}.

SHA-256 of ${name}.mp4: \`${sha256(finalMp4)}\`

To edit again: \`./edit skill wrap restore ${name}\`
`);

// 5. Clean up: only what is now safely zipped, plus engine temp files from finished runs.
if (!opt.keep) {
  for (const p of [`projects/${name}`, `out/${name}.mp4`, ...work]) fs.rmSync(path.join(ROOT, p), { recursive: true, force: true });
  if (!guard({ needGB: 0, quiet: true }).mine.some(p => /chrome|hyperframes/i.test(p.CommandLine || ''))) {
    for (const f of fs.readdirSync(path.join(ROOT, '.tmp'))) {
      if (/^(puppeteer_dev_chrome_profile|hf-ffmpeg-cwd|hyperframes-extract-cache)|^[0-9a-f-]{36}\.tmp$/.test(f)) fs.rmSync(path.join(ROOT, '.tmp', f), { recursive: true, force: true });
    }
  }
}
cleanup();
console.log(`\narchive/${name}/
  ${name}.mp4          ${mb(finalMp4)} MB
  ${name}-web.mp4      ${mb(webMp4)} MB
  ${name}-web.webm     ${mb(webWebm)} MB
  ${name}-preview.webp ${mb(preview)} MB
  ${name}-project.zip  ${mb(zips.project)} MB
  ${name}-work.zip     ${mb(zips.work)} MB
  README.md, LESSONS.md
${opt.keep ? 'Kept the working copies (--keep).' : `Removed the working copies: projects/${name}, out/${name}.mp4, ${work.join(', ')}.`}
Fill in archive/${name}/LESSONS.md: what slowed this edit and what to change in the tool.`);
