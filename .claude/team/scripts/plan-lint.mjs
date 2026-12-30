#!/usr/bin/env node
// plan-lint: checks a run's plan.md against its prd.md (TEAM.md §5.3 and §11), and computes and
// checks plan_sha.
//
// Usage, from the repo root:
//   node .claude/team/scripts/plan-lint.mjs <run folder>                    lint the plan
//   node .claude/team/scripts/plan-lint.mjs <run folder> --hash             print plan_sha
//   node .claude/team/scripts/plan-lint.mjs <run folder> --check <plan_sha> check the plan only grew
//
// plan_sha is "[bytes]:[hash]" of the whole plan.md. After approval the plan only grows at the end,
// so --check passes while the first [bytes] bytes are unchanged.
// Output: PASS, or one FAIL line per problem, each with its fix, and a last FAILED line with the
// failing checks, which is the fingerprint the Lead compares. Exit 0 on pass, 1 on failure, 2 if it
// can't run. Plan changes that state.json marks as rejected stay in the file and are not checked.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  readText, readJson, fatal, stripComments, maskCode, blocks, children, placeholders,
  parsePrd, qaOnlyAcs, ids, RE, planSha, report,
} from './lib.mjs';

const [run, opt, value] = process.argv.slice(2);
if (!run || run.startsWith('--')) fatal('usage: node plan-lint.mjs <run folder> [--hash | --check <plan_sha>]');
const planPath = join(run, 'plan.md');

if (opt === '--hash') {
  if (!existsSync(planPath)) fatal(`no plan.md in ${run}`);
  console.log(planSha(readFileSync(planPath)));
  process.exit(0);
}

if (opt === '--check') {
  const m = (value || '').match(/^(\d+):([0-9a-f]{16})$/);
  if (!m) fatal('usage: node plan-lint.mjs <run folder> --check <bytes>:<hash>, the plan_sha in state.json');
  const fail = (why) =>
    process.exit(report([{ check: 'plan-modified', msg: `${why} See what changed with: git diff HEAD -- ${planPath}` }]));
  if (!existsSync(planPath)) fail('plan.md is missing.');
  const buf = readFileSync(planPath);
  const bytes = Number(m[1]);
  if (buf.length < bytes) fail(`plan.md is shorter than the approved version (${buf.length} of ${bytes} bytes).`);
  if (planSha(buf.subarray(0, bytes)) !== value) fail('plan.md no longer starts with the approved content: something already in it changed.');
  console.log('PASS');
  process.exit(0);
}

if (opt) fatal(`unknown option ${opt}. Use --hash or --check <plan_sha>.`);

// ---- Lint ----

const prdPath = join(run, 'prd.md');
if (!existsSync(prdPath)) fatal(`no prd.md in ${run}`);
if (!existsSync(planPath)) {
  process.exit(report([{ check: 'file', msg: 'no plan.md in the run folder. Write it from .claude/team/templates/plan.md.' }]));
}

const prd = parsePrd(readText(prdPath));
const prdAcs = new Set(prd.acs.map((a) => a.id));
const prdStories = new Set(prd.stories.map((s) => s.id));
const prdNfrs = new Set(prd.nfrs.map((x) => x.id));
const state = readJson(join(run, 'state.json'));
const pcStatus = (state && state.plan_changes) || {};

const rawPlan = readText(planPath);
const clean = stripComments(rawPlan);
const masked = maskCode(clean);
const cleanLines = clean.split('\n');
const maskedLines = masked.split('\n');
/** The line with its inline code, or '' when the line is inside a code block. */
const line = (n) => (maskedLines[n - 1].trim() ? cleanLines[n - 1] : '');
const all = blocks(masked);

const fails = [];
const add = (check, msg) => fails.push({ check, msg });
const isNone = (v) => /^["'`]?none["'`]?\.?$/i.test(v.trim());
const RUNS_APP = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|preview)\b|\bnext\s+(?:dev|start)\b|\bvercel\s+dev\b/;

function fieldsOf(lines, names) {
  const out = {};
  for (const { n } of lines) {
    const m = line(n).replace(/\*\*/g, '').match(/^\s*[-*]\s+([A-Za-z][A-Za-z -]*?)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = names.find((k) => k.toLowerCase() === m[1].toLowerCase());
    if (!key) continue;
    if (out[key]) out[key].dup = true;
    else out[key] = { value: m[2].trim(), line: n };
  }
  return out;
}

function checkFields(owner, f, names, optional = []) {
  for (const name of names) {
    const hint = optional.includes(name) ? ', or write none' : '';
    if (!f[name]) add('fields', `${owner} has no "- ${name}:" line. Add it${hint}.`);
    else if (f[name].dup) add('fields', `${owner} has "- ${name}:" twice. Keep one.`);
    else if (!f[name].value) add('fields', `${owner}: "- ${name}:" is empty. Fill it in${hint}.`);
  }
}

// Sections
const REQUIRED = ['Summary', 'Scope', 'Technical decisions', 'Contracts', 'Data safety', 'QA-only ACs', 'Tasks', 'Clarifications and plan changes'];
const CLAR = 'Clarifications and plan changes';
const h2 = all.filter((b) => b.level === 2);
const sec = {};
for (const name of REQUIRED) {
  const found = h2.filter((b) => b.title.toLowerCase() === name.toLowerCase());
  if (!found.length) add('sections', `no "## ${name}" section. Add it from the plan template.`);
  else {
    if (found.length > 1) add('sections', `"## ${name}" appears ${found.length} times. Keep one.`);
    sec[name] = found[0];
  }
}
if (sec[CLAR] && h2[h2.length - 1] !== sec[CLAR]) {
  add('sections', `"## ${CLAR}" must be the last section: entries are appended at the end of the file.`);
}
for (const name of REQUIRED.filter((x) => x !== CLAR)) {
  if (sec[name] && !sec[name].body.some(({ n }) => cleanLines[n - 1].trim() !== '')) add('sections', `"## ${name}" is empty. Fill it in, or write None.`);
}

// Entries: clarifications and plan changes
const entries = [];
if (sec[CLAR]) {
  for (const b of children(all, sec[CLAR], 3)) {
    const m = b.title.match(/^(CL|PC)-(\d+)\s*·\s*(\d{4}-\d{2}-\d{2})\s*·\s*(.+)$/);
    if (!m) {
      add('sections', `line ${b.line}: "### ${b.title}" isn't an entry. Write "### CL-n · YYYY-MM-DD · from T…" or "### PC-n · YYYY-MM-DD · from T…".`);
      continue;
    }
    const id = `${m[1]}-${m[2]}`;
    entries.push({ kind: m[1], id, block: b, origin: m[4], rejected: m[1] === 'PC' && pcStatus[id] === 'rejected', tasks: [] });
  }
}
const seenEntries = new Map();
for (const e of entries) {
  if (seenEntries.has(e.id)) add('ids', `${e.id} is used twice (lines ${seenEntries.get(e.id)} and ${e.block.line}). Use the next free number.`);
  else seenEntries.set(e.id, e.block.line);
}

// Text checks, skipping rejected plan changes
const skip = new Set();
for (const e of entries.filter((x) => x.rejected)) for (let n = e.block.line; n <= e.block.end; n++) skip.add(n);
const visible = maskedLines.map((t, i) => (skip.has(i + 1) ? '' : t)).join('\n');
for (const p of placeholders(visible)) {
  add('placeholder', `line ${p.line}: template placeholder ${p.text}. Fill it in; put literal brackets in \`code\`.`);
}
visible.split('\n').forEach((t, i) => {
  const s = t.trim();
  if (!s) return;
  if (/\b(TBD|TODO|FIXME)\b|\?\?/.test(s) || (s.endsWith('?') && !/^[-*]\s+Question\s*:/i.test(s))) {
    add('open-question', `line ${i + 1}: "${s.slice(0, 60)}" reads as an open question. Decide it with the most conservative option consistent with the PRD and record it as a CL entry.`);
  }
});

// Technical decisions and contracts
const decisions = new Map();
if (sec['Technical decisions']) {
  for (const { n } of sec['Technical decisions'].body) {
    const t = line(n);
    const m = t.match(/^\s*[-*]\s+(D\d+)\s*[·:—–-]\s*\S/);
    if (m) {
      if (decisions.has(m[1])) add('ids', `${m[1]} is used twice (lines ${decisions.get(m[1])} and ${n}). Give each decision its own ID.`);
      else decisions.set(m[1], n);
    } else if (/^\s*[-*]\s+\S/.test(t) && !isNone(t.replace(/^\s*[-*]\s+/, ''))) {
      add('fields', `line ${n}: a technical decision without ID. Start it with "D${decisions.size + 1} · ".`);
    }
  }
}
const contracts = new Map();
if (sec.Contracts) {
  for (const b of children(all, sec.Contracts, 3)) {
    const m = b.title.match(/^(CT-\d+)\b/);
    if (!m) add('sections', `line ${b.line}: "### ${b.title}" has no ID. Start contract headings with CT-n.`);
    else if (contracts.has(m[1])) add('ids', `${m[1]} is used twice (lines ${contracts.get(m[1])} and ${b.line}). Give each contract its own ID.`);
    else contracts.set(m[1], b.line);
  }
}

// Tasks, in "## Tasks" and inside plan changes
const TASK_FIELDS = ['ACs', 'Depends on', 'Files', 'Contracts', 'Decisions', 'Verify'];
const tasks = new Map();
function addTask(b, entry) {
  const hashes = '#'.repeat(b.level);
  const m = b.title.match(/^(T\d+)(\s+\[P\])?\s*[·:—–-]\s*(.+)$/);
  if (!m) {
    add('sections', `line ${b.line}: "${hashes} ${b.title}" isn't a task heading. Write "${hashes} T<n> · Title", with [P] after the ID when it applies.`);
    return;
  }
  if (tasks.has(m[1])) {
    add('ids', `${m[1]} is used twice (lines ${tasks.get(m[1]).line} and ${b.line}). New tasks take the next free number.`);
    return;
  }
  const t = { id: m[1], line: b.line, entry: entry ? entry.id : null, rejected: entry ? entry.rejected : false, acs: [], deps: [] };
  t.fields = fieldsOf(b.body, TASK_FIELDS);
  tasks.set(t.id, t);
  if (entry) entry.tasks.push(t.id);
}
if (sec.Tasks) {
  const list = children(all, sec.Tasks, 3);
  if (!list.length) add('sections', '"## Tasks" has no task. Add "### T1 · Title" blocks.');
  for (const b of list) addTask(b, null);
}
for (const e of entries.filter((x) => x.kind === 'PC')) for (const b of children(all, e.block, 4)) addTask(b, e);
const known = new Set([...tasks.values()].filter((t) => !t.rejected).map((t) => t.id));

for (const t of tasks.values()) {
  if (t.rejected) continue;
  const f = t.fields;
  const owner = `${t.id} (line ${t.line})`;
  checkFields(owner, f, TASK_FIELDS, ['ACs', 'Depends on', 'Contracts', 'Decisions']);
  const listed = (name, re, what, valid, where) => {
    const v = f[name] && !f[name].dup ? f[name].value : '';
    if (!v || isNone(v)) return [];
    const list = ids(re, v);
    if (!list.length) add('fields', `${t.id}: "${name}:" names no ${what}. Write their IDs, or none.`);
    for (const x of list) if (!valid.has(x)) add('refs', `${t.id} names ${x}, which isn't ${where}.`);
    return list;
  };
  t.acs = listed('ACs', RE.ac, 'AC', prdAcs, 'in the PRD');
  t.deps = listed('Depends on', RE.task, 'task', known, 'a task in the plan');
  listed('Contracts', RE.contract, 'contract', contracts, 'under "## Contracts"');
  listed('Decisions', RE.decision, 'decision', decisions, 'under "## Technical decisions"');
  if (f.Files && f.Files.value && !/`[^`]+`/.test(f.Files.value)) {
    add('fields', `${t.id}: "Files:" has no path in backticks. List each file as \`path\`, tests included.`);
  }
  if (f.Verify && f.Verify.value) {
    if (!/`[^`]+`/.test(f.Verify.value)) add('fields', `${t.id}: "Verify:" has no command in backticks. Write commands such as \`npm test -- path\`.`);
    if (RUNS_APP.test(f.Verify.value)) add('verify-cmd', `${t.id}: "Verify:" runs the app. Engineers never run it: use tests, typecheck or lint.`);
  }
}

// Entry fields, superseded tasks and references
const superseded = new Map();
for (const e of entries) {
  if (e.rejected) continue;
  const kids = children(all, e.block, 4);
  const stop = kids.length ? kids[0].line : e.block.end + 1;
  const head = e.block.body.filter(({ n }) => n < stop);
  for (const x of ids(RE.task, e.origin)) if (!known.has(x)) add('refs', `${e.id} comes from ${x}, which doesn't exist.`);
  if (e.kind === 'CL') {
    const f = fieldsOf(head, ['Question', 'Decision', 'Why', 'Affects']);
    checkFields(e.id, f, ['Question', 'Decision', 'Why', 'Affects']);
    const v = (f.Affects && f.Affects.value) || '';
    for (const a of ids(RE.ac, v)) if (!prdAcs.has(a)) add('refs', `${e.id} affects ${a}, which isn't in the PRD.`);
    for (const x of ids(RE.task, v)) if (!known.has(x)) add('refs', `${e.id} affects ${x}, which doesn't exist.`);
    if (kids.length) add('sections', `${e.id} is a clarification but has tasks. A change to tasks is a plan change (PC).`);
  } else {
    const f = fieldsOf(head, ['Problem', 'Change', 'ACs']);
    checkFields(e.id, f, ['Problem', 'Change', 'ACs']);
    const change = (f.Change && f.Change.value) || '';
    const sup = ids(RE.task, (change.match(/supersed\w*\s+([^·;]*)/i) || [])[1] || '');
    const adds = ids(RE.task, (change.match(/\badds?\s+((?:(?!supersed)[^·;])*)/i) || [])[1] || '');
    for (const a of adds) if (!e.tasks.includes(a)) add('fields', `${e.id} says it adds ${a}, but has no "#### ${a} · …" task.`);
    if (!e.tasks.length && !sup.length) add('fields', `${e.id} neither adds nor supersedes a task. A change that leaves the tasks alone is a clarification (CL).`);
    for (const s of sup) {
      if (!known.has(s)) add('refs', `${e.id} supersedes ${s}, which doesn't exist.`);
      else if (e.tasks.includes(s)) add('refs', `${e.id} supersedes its own task ${s}.`);
      else superseded.set(s, e.id);
    }
  }
}
if (sec.Scope) {
  for (const { n } of sec.Scope.body) {
    const t = line(n);
    for (const x of ids(RE.us, t)) if (!prdStories.has(x)) add('refs', `Scope names ${x}, which isn't in the PRD.`);
    for (const x of ids(RE.nfr, t)) if (!prdNfrs.has(x)) add('refs', `Scope names ${x}, which isn't in the PRD.`);
    for (const x of ids(RE.task, t)) if (!known.has(x)) add('refs', `Scope names ${x}, which isn't a task in the plan.`);
  }
}

// Coverage: every AC in an active task or under QA-only ACs
const active = [...tasks.values()].filter((t) => !t.rejected && !superseded.has(t.id));
const qaOnly = qaOnlyAcs(rawPlan);
for (const q of qaOnly) {
  if (!prdAcs.has(q.id)) add('refs', `"## QA-only ACs" names ${q.id}, which isn't in the PRD.`);
  if (q.reason.length < 3) add('fields', `${q.id} under "## QA-only ACs" has no reason. Say why no automated test can check it.`);
}
const covered = new Set([...active.flatMap((t) => t.acs), ...qaOnly.map((q) => q.id)]);
for (const a of prd.acs) {
  if (!covered.has(a.id)) {
    add('coverage', `${a.id} isn't covered: no active task names it and it isn't under "## QA-only ACs". Add it to a task, or list it as QA-only with the reason.`);
  }
}

// Dependencies: no cycles. A superseded dependency stands for the tasks of the plan change that superseded it.
const entryById = new Map(entries.map((e) => [e.id, e]));
function resolve(id, seen = new Set()) {
  if (!superseded.has(id)) return [id];
  if (seen.has(id)) return [];
  seen.add(id);
  return entryById.get(superseded.get(id)).tasks.flatMap((x) => resolve(x, seen));
}
const graph = new Map(active.map((t) => [t.id, t.deps.filter((d) => known.has(d)).flatMap((d) => resolve(d))]));
const color = new Map();
const cycles = new Set();
function dfs(u, path) {
  color.set(u, 1);
  path.push(u);
  for (const v of graph.get(u) || []) {
    if (!graph.has(v)) continue;
    if (color.get(v) === 1) cycles.add([...path.slice(path.indexOf(v)), v].join(' → '));
    else if (!color.get(v)) dfs(v, path);
  }
  path.pop();
  color.set(u, 2);
}
for (const u of graph.keys()) if (!color.get(u)) dfs(u, []);
for (const c of cycles) add('deps', `dependency cycle: ${c}. Break it so that every task can start once its dependencies are done.`);

process.exit(report(fails, `PASS · ${active.length} active ${active.length === 1 ? 'task' : 'tasks'}, ${prd.acs.length} ACs covered`));
