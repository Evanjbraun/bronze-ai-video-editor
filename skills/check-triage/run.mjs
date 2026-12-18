// skill check-triage <project> [--run]
// Summarise check.json (optionally re-running the gate) into grouped findings + the known fix.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { flags, projectDir, die, ROOT } from '../lib.mjs';

const FIX = {
  text_occluded: 'Intentional cover (strike line, stamp)? add data-layout-allow-occlusion to the COVERING element.',
  content_overlap: 'Two states visible at once: clear the old before the new enters (no shared frames), or data-layout-allow-overlap on that block.',
  line_unread: 'Land it earlier or cut words: hold 0.5 s + 0.3 s/word; the last line needs >= 2 s.',
  motion_appears_late: 'Motion sampler steps ~0.18 s: give bySec >= landing + 0.2 and prove the exact frame with snapshot --at.',
  motion_selector_missing: 'Selector typo or element renamed: one unique #id per assertion.',
  outside_safe_zone: 'Key copy must sit in x 140-760, y 320-1200 (incl. tape backing).',
  canvas_overflow: 'Entrance travel? data-layout-allow-overflow on the smallest wrapper.',
  escaped_container: 'Video offset inside a cropping wrapper: data-layout-allow-overflow on the wrapper.',
  text_below_floor: 'Reading text must be >= 28 px.',
  dead_stretch: 'Nothing moves for 3 s: add a camera move or a reveal (or data-hold if deliberate).',
  first_frame_empty: 'Frame 0 is the thumbnail: show the hook text at t=0 (animate from a visible state).',
  timeline_track_too_dense: 'OK for HUD/montage files with many timed records; document in REVIEW.md.',
  gsap_css_transform_conflict: 'No CSS transform on a GSAP-tweened element; put rotation in the fromTo.',
  gsap_animates_clip_element: 'Animate a child of the .clip, never the timed element.',
  video_missing_muted: 'Add muted playsinline (audio comes from the matching <audio>).',
  composition_unmounted: 'Delete unused files in compositions/ (e.g. the template opening.html) or mount them.',
  container_overflow: 'Text wider than its box: shorten it or use a smaller class (.tape.sm/.xs, .stamp.sm).',
  font_family_without_font_face: 'Declare @font-face to assets/fonts in the linked CSS; use PS-prefixed family names.',
};
const { pos, opt } = flags(process.argv.slice(2), ['run']);
const dir = projectDir(pos[0]);
if (opt.run) spawnSync(process.execPath, [path.join(ROOT, 'scripts/editor.mjs'), 'check', pos[0]], { stdio: 'ignore', env: process.env, windowsHide: true });
const file = path.join(dir, 'check.json');
if (!fs.existsSync(file)) die('No check.json yet: run with --run');
const r = JSON.parse(fs.readFileSync(file, 'utf8'));
const age = Math.round((Date.now() - fs.statSync(file).mtimeMs) / 60000);
console.log(`check ok=${r.ok} browserSkipped=${r.browserSkipped} (check.json ${age} min old)`);
const groups = new Map();
for (const sec of ['lint', 'runtime', 'layout', 'motion', 'contrast', 'craft', 'audio']) {
  const s = r[sec] || {};
  console.log(`  ${sec.padEnd(8)} ok=${s.ok} err=${s.errorCount ?? 0} warn=${s.warningCount ?? 0}${s.checked != null ? ` passed=${s.passed}/${s.checked}` : ''}`);
  for (const f of s.findings || []) {
    const k = `${f.severity}|${f.code}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(`${f.selector ?? ''} @${f.time ?? f.sampleTime ?? '-'}  ${(f.message || '').slice(0, 140)}${f.suggestedColor ? ` -> ${f.suggestedColor}` : ''}`);
  }
}
for (const [k, xs] of [...groups].sort((a, b) => (a[0].startsWith('error') ? -1 : 1))) {
  const [sev, code] = k.split('|');
  console.log(`\n[${sev}] ${code} x${xs.length}${FIX[code] ? `\n  FIX: ${FIX[code]}` : ''}`);
  xs.slice(0, 5).forEach(x => console.log(`  - ${x}`));
}
if (!groups.size) console.log('\nNo findings.');
