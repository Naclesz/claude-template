#!/usr/bin/env node
// ac-coverage: each AC of a run's PRD with the tests whose title starts with its ID, and the ACs
// the plan marks as QA-only (TEAM.md §11). The Lead puts the table in the PR description and the
// Architect uses it in the review.
//
// Usage, from the repo root: node .claude/team/scripts/ac-coverage.mjs <run folder> [--all]
//
// AC IDs repeat across PRDs (every PRD has an AC-1.1), so by default only tests added or changed
// since the run's base branch count: lines added since the merge base, plus untracked test files.
// The base comes from state.json. With --all, or without a base or git, every test file counts.
// A title may start with several IDs ("AC-1.1 AC-1.2 …"). Tests marked skip or todo, or named
// xit, xtest or xdescribe, don't count.
// Output: a Markdown report on stdout. Exit 0, also when there are gaps; 2 if it can't run.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { readText, readJson, fatal, parsePrd, qaOnlyAcs } from './lib.mjs';

const args = process.argv.slice(2);
const run = args.find((a) => !a.startsWith('--'));
const scanAll = args.includes('--all');
if (!run) fatal('usage: node ac-coverage.mjs <run folder> [--all]');
const prdPath = join(run, 'prd.md');
if (!existsSync(prdPath)) fatal(`no prd.md in ${run}`);

const prd = parsePrd(readText(prdPath));
const planPath = join(run, 'plan.md');
const qaOnly = existsSync(planPath) ? qaOnlyAcs(readText(planPath)) : [];
const state = readJson(join(run, 'state.json'));
const runId = (state && state.run_id) || basename(resolve(run));

function git(argv) {
  try {
    return execFileSync('git', argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}
const top = git(['rev-parse', '--show-toplevel']);
const root = top ? top.trim() : process.cwd();

const IGNORED = /^(node_modules|\.git|\.next|\.claude|\.logs|dist|build|coverage|docs\/specs)\/|\/node_modules\//;
const isTest = (f) =>
  !IGNORED.test(f) && /\.[cm]?[jt]sx?$/.test(f) && (/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || /(^|\/)__tests__\//.test(f));

function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const rel = dir ? `${dir}/${name}` : name;
    if (IGNORED.test(`${rel}/`)) continue;
    const st = statSync(join(root, rel));
    if (st.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

let files;
let untracked = new Set();
if (top) {
  files = (git(['-C', root, 'ls-files', '-co', '--exclude-standard']) || '').split('\n').filter(Boolean);
  untracked = new Set((git(['-C', root, 'ls-files', '--others', '--exclude-standard']) || '').split('\n').filter(Boolean));
} else {
  files = walk('');
}
files = [...new Set(files)].filter(isTest).filter((f) => existsSync(join(root, f))).sort();

// Scope: the lines added since the merge base with the base branch.
let scope = 'all test files';
let added = null;
const base = state && state.base;
if (!scanAll && top && base) {
  const mb = (git(['-C', root, 'merge-base', base, 'HEAD']) || git(['-C', root, 'merge-base', `origin/${base}`, 'HEAD']) || '').trim();
  if (mb) {
    added = new Map();
    const diff = git(['-C', root, 'diff', '-U0', '--no-color', '--no-ext-diff', mb, '--', ...files]) || '';
    let file = null;
    for (const l of diff.split('\n')) {
      const f = l.match(/^\+\+\+ (?:b\/)?(.*)$/);
      if (f) {
        file = f[1] === '/dev/null' ? null : f[1];
        if (file && !added.has(file)) added.set(file, []);
        continue;
      }
      const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
      if (h && file) {
        const start = Number(h[1]);
        const count = h[2] === undefined ? 1 : Number(h[2]);
        if (count > 0) added.get(file).push([start, start + count - 1]);
      }
    }
    scope = `tests added or changed since \`${base}\` (merge base \`${mb.slice(0, 7)}\`)`;
  }
}
const counts = (file, n) => !added || untracked.has(file) || (added.get(file) || []).some(([a, b]) => n >= a && n <= b);

// Test titles that start with AC IDs.
const TITLE = /(['"`])\s*(AC-\d+\.\d+(?:[\s,/&+]+AC-\d+\.\d+)*)/g;
const CALLEE = /^(?:it|test|describe|suite|xit|xtest|xdescribe)$/;
function calleeBefore(src, pos) {
  let i = pos - 1;
  while (i >= 0 && /\s/.test(src[i])) i--;
  if (src[i] !== '(') return null;
  i--;
  while (i >= 0 && /\s/.test(src[i])) i--;
  if (src[i] === ')') {
    // it.each(table)('AC-1.1 …')
    let depth = 0;
    for (; i >= 0; i--) {
      if (src[i] === ')') depth++;
      else if (src[i] === '(' && --depth === 0) break;
    }
    i--;
  } else if (src[i] === '`') {
    // it.each`table`('AC-1.1 …')
    i--;
    while (i >= 0 && src[i] !== '`') i--;
    i--;
  }
  const end = i + 1;
  while (i >= 0 && /[\w$.]/.test(src[i])) i--;
  return src.slice(i + 1, end);
}

const byAc = new Map(prd.acs.map((a) => [a.id, []]));
const skipped = [];
const unknown = [];
let older = 0;
for (const file of files) {
  const src = readText(join(root, file));
  for (const m of src.matchAll(TITLE)) {
    const callee = calleeBefore(src, m.index);
    if (!callee) continue;
    const parts = callee.split('.');
    if (!CALLEE.test(parts[0])) continue;
    const n = src.slice(0, m.index).split('\n').length;
    const where = `\`${file}:${n}\``;
    const acIds = [...new Set(m[2].match(/AC-\d+\.\d+/g))];
    if (!counts(file, n)) {
      older += 1;
      continue;
    }
    if (parts[0].startsWith('x') || parts.some((p) => /^(skip|skipIf|todo)$/.test(p))) {
      skipped.push(`${where} (${acIds.join(', ')})`);
      continue;
    }
    for (const id of acIds) {
      if (byAc.has(id)) byAc.get(id).push(where);
      else unknown.push(`${id} at ${where}`);
    }
  }
}

const cell = (s) => s.replace(/\|/g, '\\|');
const qaById = new Map(qaOnly.map((q) => [q.id, q.reason]));
const out = [`# AC coverage · ${runId}`, '', `Scope: ${scope}.`, '', '| AC | Tests |', '|---|---|'];
const gaps = [];
for (const a of prd.acs) {
  const tests = byAc.get(a.id);
  const shown = tests.slice(0, 5).join(', ') + (tests.length > 5 ? ` and ${tests.length - 5} more` : '');
  const qa = qaById.has(a.id) ? `QA-only: ${cell(qaById.get(a.id).slice(0, 80))}` : '';
  if (!tests.length && !qa) gaps.push(a.id);
  out.push(`| ${a.id} | ${[shown, qa].filter(Boolean).join(' · ') || '**none**'} |`);
}
out.push('', `- Gaps: ${gaps.length ? gaps.join(', ') : 'none'}`);
out.push(`- QA-only: ${qaOnly.length ? qaOnly.map((q) => q.id).join(', ') : 'none'}`);
if (skipped.length) out.push(`- Skipped, not counted: ${skipped.join('; ')}`);
if (unknown.length) out.push(`- IDs not in this PRD: ${unknown.join('; ')}`);
if (older) out.push(`- Older tests with AC IDs, outside the scope and not counted: ${older}`);
console.log(out.join('\n'));
