// skill scene-kit init  <project> --dur 55 [--acts "0:gold,8:red,25:night,36.45:green!,52:gold"] [--flash 36.4667]
// skill scene-kit hud   <project> --csv season.csv --at "4=8.45,5=10.35" [--prefill 3]
// skill scene-kit scene <project> <id> --start S --dur D [--panel wide|43|full|trade|none] [--clip name] [--gain 1]
//                        [--csv f --week N] [--stamp "TEXT|SUB@t:color"] [--tape "TEXT@t:color;TEXT2@t2:color"] [--frame color] [--replace]
// Generates the sports-recap look (skills/scene-kit/sports-recap.css) and inserts root lines at the @markers in index.html.
import fs from 'node:fs';
import path from 'node:path';
import { flags, projectDir, die, ROOT, round } from '../lib.mjs';

const { pos, opt } = flags(process.argv.slice(2), ['replace', 'force']);
const [cmd, name, sid] = pos;
const dir = projectDir(name), index = path.join(dir, 'index.html');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rootDur = () => +fs.readFileSync(index, 'utf8').match(/data-duration="([\d.]+)"/)[1];
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); console.log(`wrote ${path.relative(dir, f)}`); };

function insert(marker, line, keys) { // insert before marker; --replace swaps lines containing any key string
  let s = fs.readFileSync(index, 'utf8');
  if (!s.includes(marker)) { console.log(`(no ${marker} marker in index.html; add manually)\n${line}`); return; }
  const has = keys.some(k => s.includes(k));
  if (has && !opt.replace) { console.log(`(exists, use --replace) ${line.trim().slice(0, 90)}...`); return; }
  if (has) s = s.split('\n').filter(l => !keys.some(k => l.includes(k))).join('\n');
  s = s.replace(marker, `${line}\n    ${marker}`);
  fs.writeFileSync(index, s);
}
function csvRows(file) {
  const [head, ...rows] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).map(l => l.split(',').map(c => c.trim().replace(/^"|"$/g, '')));
  const team = (head[2] || 'us').replace(/_?score$/i, '').replace(/_/g, ' ').trim().toUpperCase();
  return { team, rows: rows.map(([week, opp, us, them, result, record]) => ({ week: +week, opp, us, them, result: result.toUpperCase(), record })) };
}

if (cmd === 'init') {
  const dur = +(opt.dur || 0) || die('init needs --dur <seconds>');
  const lib = path.join(ROOT, 'library');
  fs.copyFileSync(path.join(ROOT, 'skills', 'scene-kit', 'sports-recap.css'), path.join(dir, 'assets/recap.css'));
  for (const f of ['LeagueGothic-400.woff2', 'Oswald-700.woff2', 'ArchivoBlack-400.woff2', 'Inter-900.woff2', 'OFL.txt']) fs.copyFileSync(path.join(lib, 'fonts', f), path.join(dir, 'assets/fonts', f));
  const TINT = { gold: 'rgba(255,210,63,0.24), rgba(255,210,63,0) 72%', red: 'rgba(255,40,30,0.34), rgba(110,0,0,0.12) 78%', green: 'rgba(34,227,107,0.28), rgba(0,80,30,0.12) 78%', blue: 'rgba(60,120,255,0.28), rgba(0,20,80,0.12) 78%', night: null };
  const acts = String(opt.acts || '0:gold').split(',').map(a => { const [t, c] = a.split(':'); return { t: +t, c: c.replace('!', ''), snap: c.endsWith('!') }; });
  const layers = acts.map((a, i) => `    <div id="bd-a${i}" class="bd-tint" data-layout-ignore style="background:${TINT[a.c] ? `radial-gradient(ellipse at 50% 44%, ${TINT[a.c]})` : 'linear-gradient(180deg, rgba(36,44,62,0.55), rgba(4,5,9,0.9))'}"></div>`).join('\n');
  const tw = acts.map((a, i) => {
    const d = a.snap ? 0.05 : 0.4, ease = a.snap ? 'none' : 'power2.inOut', lines = [];
    lines.push(i === 0 ? `tl.set('#bd-a0', { opacity: 1 }, 0);` : `tl.fromTo('#bd-a${i}', { opacity: 0 }, { opacity: 1, duration: ${d}, ease: '${ease}' }, ${round(a.t - d / 2, 3)});`);
    if (i > 0) lines.push(`tl.fromTo('#bd-a${i - 1}', { opacity: 1 }, { opacity: 0, duration: ${d}, ease: '${ease}', ...NI }, ${round(a.t - d / 2, 3)});`);
    return '    ' + lines.join('\n    ');
  }).join('\n');
  write(path.join(dir, 'compositions/backdrop.html'), `<template>
  <style>
    #root { position:absolute; inset:0; overflow:hidden; background:#0b0b0e; }
    #bd-stripes { position:absolute; left:-400px; top:-400px; width:1880px; height:2720px; background:repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0 3px, rgba(255,255,255,0) 3px 34px); }
    .bd-tint { position:absolute; inset:0; opacity:0; }
    #bd-vignette { position:absolute; inset:0; background:radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 52%, rgba(0,0,0,0.7) 100%); }
  </style>
  <div id="root" data-composition-id="backdrop" data-width="1080" data-height="1920" data-duration="${dur}">
    <div id="bd-stripes" data-layout-ignore></div>
${layers}
    <div id="bd-vignette" data-layout-ignore></div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const NI = { immediateRender: false };
    tl.to({}, { duration: ${dur} }, 0);
    tl.fromTo('#bd-stripes', { x: 0, y: 0 }, { x: -240, y: -120, duration: ${dur}, ease: 'none' }, 0);
    // Act colour floods (edit times/colours with init --acts; "!" = instant flood for a drop).
${tw}
    window.__timelines = window.__timelines || {};
    window.__timelines.backdrop = tl;
  </script>
</template>
`);
  if (/YOUR NEXT|compositions\/opening\.html" data-start="0" data-duration="25"/.test(fs.readFileSync(index, 'utf8')) || opt.force) {
    write(index, `<!doctype html>
<html lang="en" data-resolution="portrait">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=1080, height=1920">
  <script src="assets/gsap.min.js"></script>
  <link rel="stylesheet" href="assets/recap.css">
  <style>
    html,body { margin:0; width:1080px; height:1920px; overflow:hidden; background:#0b0b0e; }
    #root { position:relative; width:1080px; height:1920px; overflow:hidden; background:#0b0b0e; }
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="${dur}" data-width="1080" data-height="1920" data-fps="30">
    <div id="backdrop" class="host clip" data-composition-id="backdrop" data-composition-src="compositions/backdrop.html" data-start="0" data-duration="${dur}" data-width="1080" data-height="1920" data-track-index="0" data-track-kind="graphics"></div>
    <!-- @videos -->
    <!-- @scenes -->
    <!-- @hud -->
    <!-- @overlays (flash: host id editorial-flash-overlay, data-start = hit - 0.4667, duration 0.8, track 4) -->
    <!-- @music (one <audio id="music" data-timeline-role="music" ... data-track-index="5"> + skill mix lane attrs) -->
    <!-- @audio -->
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const NI = { immediateRender: false };
    tl.to({}, { duration: ${dur} }, 0);
    if (document.querySelector('.cam')) tl.set('.cam', { scale: 1, x: 0 }, 0);
    const punch = (sel, t, from, peak, settle) => {
      tl.fromTo(sel, { scale: from }, { scale: peak, duration: 0.08, ease: 'power4.out', ...NI }, t);
      tl.fromTo(sel, { scale: peak }, { scale: settle, duration: 0.3, ease: 'power2.out', ...NI }, t + 0.08);
    };
    const shake = (sel, t, a) => {
      [[0, -a, 0.034], [-a, a * 0.8, 0.05], [a * 0.8, -a * 0.4, 0.05], [-a * 0.4, 0, 0.07]].reduce((at, [x0, x1, d]) => {
        tl.fromTo(sel, { x: x0 }, { x: x1, duration: d, ease: 'none', ...NI }, at); return at + d; }, t);
    };
    // @camera
    window.__timelines = window.__timelines || {};
    window.__timelines.main = tl;
  </script>
</body>
</html>
`);
    fs.rmSync(path.join(dir, 'compositions/opening.html'), { force: true }); // template placeholder scene
  } else console.log('index.html already customised: link assets/recap.css and add @markers manually (see SKILL.md).');
  if (opt.flash) { // white flash peaking exactly on a hit (library flash peaks 0.464 s after its start)
    fs.copyFileSync(path.join(ROOT, 'skills', 'scene-kit', 'editorial-flash-overlay.html'), path.join(dir, 'compositions/editorial-flash-overlay.html'));
    insert('<!-- @overlays', `    <div id="editorial-flash-overlay" class="host clip" data-composition-id="editorial-flash-overlay" data-composition-src="compositions/editorial-flash-overlay.html" data-start="${round(+opt.flash - 0.464, 4)}" data-duration="0.8" data-width="1080" data-height="1920" data-track-index="4" data-track-kind="graphics"></div>`, ['id="editorial-flash-overlay"']);
  }
} else if (cmd === 'hud') {
  if (!opt.csv) die('hud needs --csv');
  const dur = rootDur(), { rows } = csvRows(opt.csv), n = rows.length, pre = +(opt.prefill || 0);
  const at = Object.fromEntries(String(opt.at || '').split(',').filter(Boolean).map(p => p.split('=').map(Number)));
  const events = rows.filter(r => at[r.week] != null).map(r => ({ ...r, t: at[r.week] })).sort((a, b) => a.t - b.t);
  const recs = [{ t: 0, rec: pre ? rows[pre - 1].record : '0-0', cls: 'c-ink' }, ...events.map(e => ({ t: e.t, rec: e.record, cls: e.result === 'W' ? 'c-win' : 'c-loss' }))];
  const max = Math.max(...rows.map(r => +r.us)), pw = Math.floor((460 - (n - 1) * 3) / n), bw = Math.floor((772 - (n - 1) * 12) / n);
  const id2 = i => String(i).padStart(2, '0');
  const recHtml = recs.map((r, i) => { const end = recs[i + 1]?.t ?? dur; return `      <div id="hud-r${id2(i + 1)}" class="clip hud-rec" data-start="${r.t}" data-duration="${round(end - r.t, 3)}" data-track-index="1"><span id="hud-r${id2(i + 1)}-t" class="hud-rec-t ${r.cls}">${esc(r.rec)}</span></div>`; }).join('\n');
  const pills = rows.map((r, i) => `      <div class="pill"><span id="hud-f${id2(i + 1)}" class="pf pf-${r.result === 'W' ? 'w' : 'l'}">${r.result === 'W' ? 'W' : 'L'}</span></div>`).join('\n');
  const bars = rows.map((r, i) => `      <div id="hud-b${id2(i + 1)}" class="bar bar-${r.result === 'W' ? 'w' : 'l'}" style="height:${Math.round(+r.us * 420 / max)}px"></div>`).join('\n');
  const preIds = rows.slice(0, pre).flatMap((r, i) => [`'#hud-f${id2(i + 1)}'`, `'#hud-b${id2(i + 1)}'`]);
  const evJs = events.map(e => { const i = rows.indexOf(rows.find(r => r.week === e.week)) + 1, ri = recs.findIndex(r => r.t === e.t) + 1; return `['#hud-f${id2(i)}', '#hud-r${id2(ri)}-t', '#hud-b${id2(i)}', ${e.t}]`; }).join(',\n      ');
  write(path.join(dir, 'compositions/hud.html'), `<template>
  <style>
    #root { position:absolute; inset:0; pointer-events:none; }
    #hud-rec-box { position:absolute; left:140px; top:322px; width:150px; height:112px; }
    .hud-rec { position:absolute; left:0; top:0; width:150px; height:112px; }
    .hud-rec-t { display:block; font:400 112px/112px 'Recap League',sans-serif; letter-spacing:1px; transform-origin:0% 55%; }
    #hud-strip { position:absolute; left:300px; top:346px; width:460px; height:64px; display:flex; justify-content:space-between; }
    .pill { position:relative; width:${pw}px; height:64px; box-sizing:border-box; border:2px solid rgba(255,255,255,0.4); border-radius:6px; }
    .pf { position:absolute; left:-2px; top:-2px; width:${pw}px; height:64px; border-radius:6px; display:flex; align-items:center; justify-content:center; font:700 28px/1 'Recap Oswald',sans-serif; opacity:0; }
    .pf-l { background:#d61f26; color:#fff; } .pf-w { background:#22e36b; color:#06120a; }
    #hud-chart { position:absolute; left:154px; top:1350px; width:772px; height:420px; display:flex; align-items:flex-end; justify-content:space-between; border-bottom:3px solid rgba(255,255,255,0.22); }
    .bar { width:${bw}px; border-radius:6px 6px 0 0; transform-origin:50% 100%; opacity:0; }
    .bar-l { background:linear-gradient(180deg, rgba(255,74,61,0.62), rgba(214,31,38,0.14)); }
    .bar-w { background:linear-gradient(180deg, rgba(43,240,111,0.62), rgba(34,227,107,0.14)); }
    #hud-chart-lab { position:absolute; left:154px; top:1784px; width:772px; text-align:center; font:700 28px/36px 'Recap Oswald',sans-serif; letter-spacing:4px; color:#9a9fa8; text-transform:uppercase; }
  </style>
  <div id="root" data-composition-id="hud" data-width="1080" data-height="1920" data-duration="${dur}">
    <div id="hud-rec-box">
${recHtml}
    </div>
    <div id="hud-strip">
${pills}
    </div>
    <div id="hud-chart" data-layout-ignore>
${bars}
    </div>
    <div id="hud-chart-lab" data-layout-ignore>Points per week · Wk 1–${n}</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    tl.to({}, { duration: ${dur} }, 0);
    ${preIds.length ? `tl.set([${preIds.join(', ')}], { opacity: 1 }, 0);` : ''}
    // [pill, record, bar, time]: each result lands on the frame its stamp lands.
    [
      ${evJs}
    ].forEach(([pill, rec, bar, t]) => {
      tl.fromTo(pill, { opacity: 0, scale: 1.9 }, { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(2)' }, t);
      tl.fromTo(rec, { y: -34, opacity: 0, scale: 1.25 }, { y: 0, opacity: 1, scale: 1, duration: 0.16, ease: 'power3.out' }, t);
      tl.fromTo(bar, { opacity: 0, scaleY: 0 }, { opacity: 1, scaleY: 1, duration: 0.35, ease: 'power3.out' }, t);
    });
    window.__timelines = window.__timelines || {};
    window.__timelines.hud = tl;
  </script>
</template>
`);
  insert('<!-- @hud -->', `    <div id="hud" class="host clip" data-composition-id="hud" data-composition-src="compositions/hud.html" data-start="0" data-duration="${dur}" data-width="1080" data-height="1920" data-track-index="3" data-track-kind="graphics"></div>`, ['id="hud"']);
} else if (cmd === 'scene') {
  if (!sid || opt.start == null || !opt.dur) die('scene needs <id> --start S --dur D');
  const start = +opt.start, dur = +opt.dur, panel = opt.panel || 'wide';
  let row = null, team = '';
  if (opt.week) { const c = csvRows(opt.csv || die('--week needs --csv')); team = c.team; row = c.rows.find(r => r.week === +opt.week) || die(`week ${opt.week} not in csv`); }
  const tone = opt.frame || (row ? (row.result === 'W' ? 'win' : 'loss') : 'gold');
  const parts = [], tw = [];
  if (panel !== 'none') parts.push(`<div class="vframe vf-${panel} vf-${tone}"></div>`);
  if (row) {
    parts.push(`<div id="${sid}-sl" class="sl">
        <div class="sl-row"><span class="sl-tag tag-week">WK ${row.week}</span><span class="sl-name">${esc(team)}</span><span class="sl-score c-${row.result === 'W' ? 'win' : 'loss'}">${row.us}</span></div>
        <div class="sl-row"><span class="sl-tag tag-vs">VS</span><span class="sl-name${row.opp.length > 18 ? ' sm' : ''}">${esc(row.opp)}</span><span class="sl-score">${row.them}</span></div>
      </div>`);
    tw.push(`tl.fromTo('#${sid}-sl', { x: -40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.15, ease: 'power3.out' }, 0);`);
  }
  let stampAt = null;
  if (opt.stamp) {
    const [, txt, t, color = tone] = String(opt.stamp).match(/^(.*)@([\d.]+)(?::(\w+))?$/) || die('--stamp "TEXT|SUB@t:color"');
    const [main, sub] = txt.split('|'); stampAt = +t;
    parts.push(`<div class="stamp-pos ${panel === '43' ? 'sp-bl43' : 'sp-bl'}"><div id="${sid}-stamp" class="stamp st-${color}${main.length > 5 ? ' sm' : ''}">${esc(main)}${sub ? `<span class="stamp-sub">${esc(sub)}</span>` : ''}</div></div>`);
    tw.push(`tl.fromTo('#${sid}-stamp', { scale: 2.3, opacity: 0, rotation: -16 }, { scale: 1, opacity: 1, rotation: -8, duration: 0.12, ease: 'power4.in' }, ${round(stampAt - 0.11, 3)});`);
  }
  if (opt.tape) {
    const tapes = String(opt.tape).split(';').map(s => { const [, txt, t, color = tone] = s.match(/^(.*)@([\d.]+)(?::(\w+))?$/) || die('--tape "TEXT@t:color;..."'); return { txt, t: +t, color }; });
    tapes.forEach((tp, i) => {
      const size = tp.txt.length > 17 ? ' xs' : tp.txt.length > 13 ? ' sm' : '';
      parts.push(`<div class="tape-pos"><div id="${sid}-tape${i}" class="tape tape-${tp.color}${size}">${esc(tp.txt)}</div></div>`);
      tw.push(`tl.fromTo('#${sid}-tape${i}', { scale: 0.6, opacity: 0, rotation: 3 }, { scale: 1, opacity: 1, rotation: -2, duration: 0.18, ease: 'back.out(2.2)' }, ${round(tp.t - 0.08, 3)});`);
      if (tapes[i + 1]) tw.push(`tl.fromTo('#${sid}-tape${i}', { opacity: 1 }, { opacity: 0, duration: 0.1, ease: 'power2.in', ...NI }, ${round(tapes[i + 1].t - 0.18, 3)});`);
    });
  }
  write(path.join(dir, `compositions/${sid}.html`), `<template>
  <style>
    #root { position:absolute; inset:0; }
    #${sid}-beat { position:absolute; inset:0; }
  </style>
  <div id="root" data-composition-id="${sid}" data-duration="${dur}" data-width="1080" data-height="1920">
    <div id="${sid}-beat" class="clip" data-start="0" data-duration="${dur}" data-track-index="1" data-beat="${sid}">
      ${parts.join('\n      ')}
    </div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const NI = { immediateRender: false };
    tl.to({}, { duration: ${dur} }, 0);
    ${tw.join('\n    ')}
    window.__timelines = window.__timelines || {};
    window.__timelines['${sid}'] = tl;
  </script>
</template>
`);
  insert('<!-- @scenes -->', `    <div id="${sid}" class="host scene clip" data-composition-id="${sid}" data-composition-src="compositions/${sid}.html" data-start="${start}" data-duration="${dur}" data-width="1080" data-height="1920" data-track-index="2" data-track-kind="graphics"></div>`, [`id="${sid}"`]);
  if (opt.clip && panel !== 'none') {
    const clip = String(opt.clip).replace(/\.(mp4|wav)$/i, '');
    insert('<!-- @videos -->', `    <div id="vw-${sid}" class="vwrap vw-${panel}" data-layout-allow-overflow><div id="cam-${sid}" class="cam"><video id="clip-${sid}" class="clip vid" src="assets/clips/${clip}.mp4" data-start="${start}" data-duration="${dur}" data-media-start="0" data-track-index="1" muted playsinline></video></div></div>`, [`id="vw-${sid}"`]);
    insert('<!-- @audio -->', `    <audio id="aud-${sid}" src="assets/clip-audio/${clip}.wav" data-start="${start}" data-duration="${dur}" data-media-start="0" data-track-index="6" data-volume="${opt.gain || 1}"></audio>`, [`id="aud-${sid}"`]);
    if (stampAt != null) insert('// @camera', `    punch('#cam-${sid}', ${round(start + stampAt, 3)}, 1, 1.1, 1.05); shake('#cam-${sid}', ${round(start + stampAt, 3)}, 12);`, [`punch('#cam-${sid}'`]);
  }
  console.log(`scene ${sid}: ${start}-${round(start + dur, 3)}s${stampAt != null ? `, stamp lands ${round(start + stampAt, 3)}s` : ''}`);
} else die('Usage: skill scene-kit <init|hud|scene> <project> ...  (see skills/scene-kit/SKILL.md)');
