// skill create-video <slug> [--for t] [--post t] [--length t] [--feel t] [--mimic file|url] [--footage t] [--music t] [--text t]
// Kickoff: makes the project (if new), writes brief.md from the answers, fills plan.md's goal and length.
import fs from 'node:fs';
import path from 'node:path';
import { flags, probe, run, die, ROOT } from '../lib.mjs';

const QUESTIONS = [
  ['for', "What's this video for?"], ['post', 'Where will it be posted?'], ['length', 'How long should it run?'],
  ['feel', 'What feeling should it leave?'], ['mimic', 'Any video to mimic?'], ['footage', "Where's your footage?"],
  ['music', 'Music: yours, mine, or none?'], ['text', 'Text on screen, or clean?'],
];
const { pos, opt } = flags(process.argv.slice(2));
const slug = pos[0];
if (!slug) die(`Usage: skill create-video <slug> ${QUESTIONS.map(([k]) => `[--${k} "answer"]`).join(' ')}`);
const unknown = Object.keys(opt).filter(k => !QUESTIONS.some(([q]) => q === k));
if (unknown.length) die(`Unknown option: --${unknown.join(', --')}. Options: ${QUESTIONS.map(([k]) => `--${k}`).join(' ')}`);
const dir = path.join(ROOT, 'projects', slug), briefFile = path.join(dir, 'brief.md');
if (!fs.existsSync(dir)) {
  const made = run(process.execPath, [path.join(ROOT, 'scripts', 'editor.mjs'), 'new-project', slug], { cwd: ROOT });
  if (made.status) die(`${made.stderr}${made.stdout}`.trim());
}

// A re-run changes only the answers it is given; the rest come from the existing brief.
const before = {};
if (fs.existsSync(briefFile)) for (const line of fs.readFileSync(briefFile, 'utf8').split(/\r?\n/)) {
  const [q, a] = line.startsWith('| ') ? line.slice(2, -2).split(/ \| (.*)/s) : [];
  const key = QUESTIONS.find(([, text]) => text === q)?.[0];
  if (key && a !== '(agent picks)') before[key] = a.replace(/\\\|/g, '|');
}
const given = k => (opt[k] === undefined || opt[k] === true ? undefined : String(opt[k]).replace(/\s+/g, ' ').trim());
const answer = k => given(k) ?? before[k] ?? '';

// "45", "45s", "1 min", "1:30", "1m30s" -> seconds
function seconds(text) {
  const mmss = text.match(/(\d+):(\d{2})/) || text.match(/(\d+)\s*m(?:in\w*)?\s*(\d+)/i);
  if (mmss) return +mmss[1] * 60 + +mmss[2];
  const n = text.match(/(\d+(?:\.\d+)?)\s*(m(?:in(?:ute)?s?)?\b)?/i);
  return n ? +n[1] * (n[2] ? 60 : 1) : null;
}

// A local mimic file gets measured, since its shape decides the format.
let reference = '';
const mimic = answer('mimic');
if (mimic && fs.existsSync(mimic) && fs.statSync(mimic).isFile()) {
  const p = probe(mimic);
  const ratio = p.width && p.height ? p.width / p.height : 0;
  const shape = !ratio ? 'no video stream' : Math.abs(ratio - 9 / 16) < 0.02 ? 'vertical 9:16'
    : Math.abs(ratio - 16 / 9) < 0.02 ? 'landscape 16:9' : `${ratio.toFixed(2)}:1 ${ratio > 1 ? 'wide' : 'tall'}`;
  reference = `${path.basename(mimic)}: ${p.width}x${p.height} (${shape}), ${p.duration} s, ${p.fps} fps, audio ${p.audio || 'none'}.`;
  if (shape !== 'vertical 9:16') reference += ' Not vertical: the engine renders 1080x1920 only.';
}

const answers = QUESTIONS.map(([k, q]) => [q, answer(k) || '(agent picks)']);
fs.writeFileSync(briefFile, [
  `# Brief: ${slug}`, '',
  'Kickoff answers from create-video. Shots, captions and timing go in plan.md.', '',
  '| question | answer |', '| --- | --- |', ...answers.map(([q, a]) => `| ${q} | ${a.replace(/\|/g, '\\|')} |`), '',
  ...(reference ? [`- Reference: ${reference}`, ''] : []),
].join('\n'));

const planFile = path.join(dir, 'plan.md');
let plan = fs.readFileSync(planFile, 'utf8');
const goal = [answer('for'), answer('feel')].filter(Boolean).join('; ');
if (goal) plan = plan.replace(/^- Goal and vibe:.*$/m, `- Goal and vibe: ${goal}`);
const len = answer('length') && seconds(answer('length'));
if (len) plan = plan.replace(/target length:\s*[0-9.]+ seconds/i, `target length: ${len} seconds`);
fs.writeFileSync(planFile, plan);

console.log(`Brief: projects/${slug}/brief.md`);
for (const [q, a] of answers) console.log(`  ${q.padEnd(31)} ${a}`);
if (reference) console.log(`  Reference: ${reference}`);
console.log(`plan.md: goal ${goal ? 'set' : 'still TODO'}, target length ${len ? `${len} s` : 'unchanged'}.`);
console.log(`Next: read skills/fast-start/SKILL.md, then ./edit skill compress <footage folder> --to inbox/${slug} and ./edit skill intake inbox/${slug}`);
