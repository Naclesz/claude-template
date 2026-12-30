#!/usr/bin/env node
// Self-test of the team scripts: node .claude/team/scripts/selftest.mjs
// Builds fixtures in a temporary folder, runs each script on them and checks the output.
// Needs Node 20 or later and git. Changes nothing outside the temporary folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, appendFileSync, existsSync, rmSync, chmodSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATES = join(HERE, '..', 'templates');

function run(script, args, cwd) {
  try {
    const out = execFileSync(process.execPath, [join(HERE, script), ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: `${e.stdout || ''}${e.stderr || ''}` };
  }
}
const failed = (out) => ((out.match(/^FAILED: (.*)$/m) || [])[1] || '').split(', ').filter(Boolean);

const PRD = `---
title: "Log chat questions"
status: approved
owner: "Juan"
created: "2026-10-13"
---

# Log chat questions

## Summary

Log every question asked in the chat, so we can see what people look for.

Success signal: the history fills up within a week.

## Problem and context

We don't know what users ask.

## Scope

### In scope

- Store each question.

### Out of scope

- Analytics dashboards. Later.

## User stories and acceptance criteria

### US-1: Log questions (Priority: Must)

As a cook, I want my questions saved so that I can find them later.

- **AC-1.1**: Given a logged-in user, when they send a question, then it appears in their history.
- **AC-1.2**: Given a logged-in user, when they send an empty question, then nothing is saved and an error shows.

### US-2: See history (Priority: Should)

As a cook, I want to see my past questions so that I can ask them again.

- **AC-2.1**: Given saved questions, when the user opens the history, then they see them newest first.

## Non-functional requirements

- **NFR-1**: The history loads in under 1 s with 100 questions.

## Open questions

- None
`;

const FENCE = '```';
const PLAN = `# Plan · Log chat questions

PRD: [prd.md](prd.md)

## Summary

Save each question through a new API route and list them on a history page.

## Scope

- In scope: US-1, US-2
- Out of scope: Nothing beyond the PRD
- NFRs: NFR-1 → T3

## Technical decisions

- D1 · Questions live in the existing store, under the user's prefix.

## Contracts

### CT-1 · Question

${FENCE}ts
type Question = { id: string; text: string; tags: string[] };
${FENCE}

## Data safety

None.

## QA-only ACs

- AC-2.1 · the order needs real data in the store

## Tasks

### T1 · Question store

- ACs: AC-1.1
- Depends on: none
- Files: \`lib/questions.ts\`, \`lib/questions.test.ts\`
- Contracts: CT-1
- Decisions: D1
- Verify: \`npm test -- lib/questions.test.ts\`

- Save and list questions per user.

### T2 · API route

- ACs: AC-1.1, AC-1.2
- Depends on: T1
- Files: \`app/api/questions/route.ts\`, \`app/api/questions/route.test.ts\`
- Contracts: CT-1
- Decisions: none
- Verify: \`npm test -- app/api/questions\`, \`npm run typecheck\`

- Reject an empty question with a 400 and save nothing.

### T3 [P] · History page

- ACs: AC-2.1
- Depends on: T1
- Files: \`app/history/page.tsx\`
- Contracts: none
- Decisions: none
- Verify: \`npm run typecheck\`

- List the questions, newest first.

## Clarifications and plan changes
`;

const PC = `
### PC-1 · 2026-10-13 · from T3
- Problem: the history needs paging.
- Change: adds T4 · supersedes T3
- ACs: AC-2.1 moves to T4; none is dropped or weakened

#### T4 · Paged history page
- ACs: AC-2.1
- Depends on: T1
- Files: \`app/history/page.tsx\`, \`app/history/page.test.tsx\`
- Contracts: CT-1
- Decisions: D1
- Verify: \`npm test -- app/history\`

- List the questions, newest first, 20 per page.
`;

const CL = `
### CL-1 · 2026-10-13 · from T2
- Question: what counts as an empty question
- Decision: a question with only spaces is empty
- Why: the most conservative reading of AC-1.2
- Affects: AC-1.2, T2
`;

function runFolder(prd = PRD, plan = PLAN, state = null) {
  const dir = mkdtempSync(join(tmpdir(), 'team-run-'));
  writeFileSync(join(dir, 'prd.md'), prd);
  if (plan !== null) writeFileSync(join(dir, 'plan.md'), plan);
  if (state) writeFileSync(join(dir, 'state.json'), JSON.stringify(state));
  return dir;
}

// ---------------- dor-check ----------------

test('dor-check passes a ready PRD', () => {
  const dir = runFolder();
  const r = run('dor-check.mjs', [join(dir, 'prd.md')]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^PASS · 2 stories, 3 ACs/);
});

test('dor-check reports each structural problem', () => {
  const cases = [
    [PRD.replace('status: approved', 'status: draft   # draft | approved'), 'front-matter'],
    [PRD.replace('owner: "Juan"\n', ''), 'front-matter'],
    [PRD.replace('- None\n', '- Which store do we use?\n'), 'open-questions'],
    [PRD.replace('then it appears in their history', 'and it appears in their history'), 'acs'],
    [PRD.replace('- **AC-2.1**', '- **AC-1.1**'), 'acs'],
    [PRD.replace('- **AC-2.1**: Given saved questions, when the user opens the history, then they see them newest first.\n', ''), 'stories'],
    [PRD.replace(' (Priority: Should)', ''), 'stories'],
    [PRD.replace('## Problem and context\n\nWe don\'t know what users ask.\n', ''), 'sections'],
    [PRD.replace('- Store each question.', '- [Capability included in this PRD]'), 'placeholder'],
  ];
  for (const [prd, check] of cases) {
    const dir = runFolder(prd, null);
    const r = run('dor-check.mjs', [join(dir, 'prd.md')]);
    assert.equal(r.code, 1, r.out);
    assert.ok(failed(r.out).includes(check), `expected ${check}:\n${r.out}`);
  }
});

test('dor-check ignores brackets in code and links', () => {
  const prd = PRD.replace('We don\'t know what users ask.', 'We don\'t know what users ask. See [issue 4](https://example.com) and `tags: string[]`.');
  const r = run('dor-check.mjs', [join(runFolder(prd, null), 'prd.md')]);
  assert.equal(r.code, 0, r.out);
});

test('dor-check fails the PRD template as it comes', { skip: !existsSync(join(TEMPLATES, 'prd.md')) }, () => {
  const r = run('dor-check.mjs', [join(TEMPLATES, 'prd.md')]);
  assert.equal(r.code, 1, r.out);
  for (const c of ['front-matter', 'open-questions', 'placeholder']) assert.ok(failed(r.out).includes(c), r.out);
});

test('dor-check exits 2 without a file', () => {
  assert.equal(run('dor-check.mjs', ['/nonexistent/prd.md']).code, 2);
});

// ---------------- plan-lint ----------------

test('plan-lint passes a valid plan', () => {
  const r = run('plan-lint.mjs', [runFolder()]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^PASS · 3 active tasks, 3 ACs covered/);
});

test('plan-lint reports each problem with its check', () => {
  const cases = [
    [PLAN.replace('- ACs: AC-1.1, AC-1.2', '- ACs: AC-1.1'), 'coverage'],
    [PLAN.replace('- ACs: AC-1.1\n- Depends on: none', '- ACs: AC-1.1\n- Depends on: T2'), 'deps'],
    [PLAN.replace('- Depends on: T1\n- Files: `app/history', '- Depends on: T3\n- Files: `app/history'), 'deps'],
    [PLAN.replace('- Decisions: D1\n', '- Decisions: D9\n'), 'refs'],
    [PLAN.replace('- ACs: AC-1.1\n', '- ACs: AC-1.9\n'), 'refs'],
    [PLAN.replace('- Contracts: none\n', '- Contracts: CT-4\n'), 'refs'],
    [PLAN.replace('- In scope: US-1, US-2', '- In scope: US-1, US-3'), 'refs'],
    [PLAN.replace('- Decisions: D1\n', ''), 'fields'],
    [PLAN.replace('- Files: `app/history/page.tsx`', '- Files: app/history/page.tsx'), 'fields'],
    [PLAN.replace('- D1 · Questions live', '- Questions live').replace('- Decisions: D1\n', '- Decisions: none\n'), 'fields'],
    [PLAN.replace('- AC-2.1 · the order needs real data in the store', '- AC-2.1').replace('- ACs: AC-2.1\n', '- ACs: none\n'), 'fields'],
    [PLAN.replace('`npm run typecheck`\n\n- List', '`npm run dev`\n\n- List'), 'verify-cmd'],
    [PLAN.replace('list them on a history page.', 'list them on a history page. Paging is TBD.'), 'open-question'],
    [PLAN.replace('list them on a history page.', 'list them on a history page. Do we need paging?'), 'open-question'],
    [PLAN.replace('# Plan · Log chat questions', '# Plan · [Feature name]'), 'placeholder'],
    [PLAN.replace('## Data safety\n\nNone.\n', ''), 'sections'],
    [PLAN.replace('## Data safety\n\nNone.\n', '## Data safety\n\n'), 'sections'],
    [`${PLAN}\n## Notes\n\nSomething.\n`, 'sections'],
    [PLAN.replace('### T3 [P] · History page', '### T2 · History page'), 'ids'],
  ];
  for (const [plan, check] of cases) {
    const r = run('plan-lint.mjs', [runFolder(PRD, plan)]);
    assert.equal(r.code, 1, `expected ${check}, got:\n${r.out}`);
    assert.ok(failed(r.out).includes(check), `expected ${check}:\n${r.out}`);
  }
});

test('plan-lint accepts fields in bold', () => {
  const r = run('plan-lint.mjs', [runFolder(PRD, PLAN.replace('- Decisions: D1\n', '- **Decisions:** D1\n'))]);
  assert.equal(r.code, 0, r.out);
});

test('plan-lint ignores HTML comments and code', () => {
  const plan = PLAN.replace('## Tasks\n', '## Tasks\n\n<!-- [Title] TBD? ### T9 · not a task -->\n');
  const r = run('plan-lint.mjs', [runFolder(PRD, plan)]);
  assert.equal(r.code, 0, r.out);
});

test('plan-lint: the FAILED line lists each failing check once, sorted', () => {
  const plan = PLAN.replace('- ACs: AC-1.1, AC-1.2', '- ACs: AC-1.1').replace('- Decisions: D1\n', '- Decisions: D9\n');
  const r = run('plan-lint.mjs', [runFolder(PRD, plan)]);
  assert.match(r.out, /^FAILED: coverage, refs$/m);
});

test('plan-lint: clarifications and plan changes', () => {
  const noQaOnly = PLAN.replace('- AC-2.1 · the order needs real data in the store', 'None.');
  // A clarification with valid references.
  assert.equal(run('plan-lint.mjs', [runFolder(PRD, noQaOnly + CL)]).code, 0);
  assert.ok(failed(run('plan-lint.mjs', [runFolder(PRD, noQaOnly + CL.replace('AC-1.2, T2', 'AC-1.2, T9'))]).out).includes('refs'));
  // A plan change that supersedes T3 and adds T4 with AC-2.1.
  const r = run('plan-lint.mjs', [runFolder(PRD, noQaOnly + PC)]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /3 active tasks/);
  // If T4 drops AC-2.1, coverage fails, because T3 is superseded.
  const bad = noQaOnly + PC.replace('#### T4 · Paged history page\n- ACs: AC-2.1', '#### T4 · Paged history page\n- ACs: none');
  assert.ok(failed(run('plan-lint.mjs', [runFolder(PRD, bad)]).out).includes('coverage'));
  // Rejected in state.json: the entry is ignored, T3 is active again.
  const ok = run('plan-lint.mjs', [runFolder(PRD, bad, { plan_changes: { 'PC-1': 'rejected' } })]);
  assert.equal(ok.code, 0, ok.out);
  // A new task can't reuse an ID, even one from a rejected entry.
  const dup = bad + PC.replace('PC-1', 'PC-2');
  assert.ok(failed(run('plan-lint.mjs', [runFolder(PRD, dup, { plan_changes: { 'PC-1': 'rejected' } })]).out).includes('ids'));
  // "adds" names a task the entry doesn't have.
  assert.ok(failed(run('plan-lint.mjs', [runFolder(PRD, noQaOnly + PC.replace('adds T4', 'adds T4, T5'))]).out).includes('fields'));
  // A task that depends on the task it supersedes can never start.
  const loop = noQaOnly + PC.replace('#### T4 · Paged history page\n- ACs: AC-2.1\n- Depends on: T1', '#### T4 · Paged history page\n- ACs: AC-2.1\n- Depends on: T3');
  assert.ok(failed(run('plan-lint.mjs', [runFolder(PRD, loop)]).out).includes('deps'));
});

test('plan-lint fails the plan template as it comes', { skip: !existsSync(join(TEMPLATES, 'plan.md')) }, () => {
  const dir = runFolder(PRD, readFileSync(join(TEMPLATES, 'plan.md'), 'utf8'));
  const r = run('plan-lint.mjs', [dir]);
  assert.equal(r.code, 1, r.out);
  assert.ok(failed(r.out).includes('placeholder'), r.out);
});

test('plan-lint: no plan.md is a failure; no prd.md is an error', () => {
  assert.equal(run('plan-lint.mjs', [runFolder(PRD, null)]).code, 1);
  const dir = runFolder();
  rmSync(join(dir, 'prd.md'));
  assert.equal(run('plan-lint.mjs', [dir]).code, 2);
});

test('plan-lint --hash and --check: the plan may only grow', () => {
  const dir = runFolder();
  const sha = run('plan-lint.mjs', [dir, '--hash']).out.trim();
  assert.match(sha, /^\d+:[0-9a-f]{16}$/);
  assert.equal(run('plan-lint.mjs', [dir, '--check', sha]).code, 0);
  appendFileSync(join(dir, 'plan.md'), CL);
  assert.equal(run('plan-lint.mjs', [dir, '--check', sha]).code, 0, 'appending keeps the check green');
  const grown = run('plan-lint.mjs', [dir, '--hash']).out.trim();
  writeFileSync(join(dir, 'plan.md'), readFileSync(join(dir, 'plan.md'), 'utf8').replace('only spaces', 'only tabs'));
  const r = run('plan-lint.mjs', [dir, '--check', grown]);
  assert.equal(r.code, 1);
  assert.match(r.out, /^FAILED: plan-modified$/m);
  assert.equal(run('plan-lint.mjs', [dir, '--check', sha]).code, 0, 'the change is after the first approval');
  writeFileSync(join(dir, 'plan.md'), PLAN.slice(0, 100));
  assert.equal(run('plan-lint.mjs', [dir, '--check', sha]).code, 1, 'a shorter plan fails');
  assert.equal(run('plan-lint.mjs', [dir, '--check', 'nonsense']).code, 2);
});

// ---------------- ac-coverage ----------------

function repo() {
  const root = mkdtempSync(join(tmpdir(), 'team-repo-'));
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', ...a], { cwd: root, stdio: 'ignore' });
  const w = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  g('init', '-q');
  w('lib/old.test.ts', "it('AC-1.1 an older feature with the same ID', () => {});\n");
  w('src/util.ts', "export const label = 'AC-1.2 not a test';\n");
  g('add', '.');
  g('commit', '-q', '-m', 'base');
  g('checkout', '-q', '-b', 'agent/run');
  const run = 'docs/specs/2026-10-13-log-chat-questions';
  w(`${run}/prd.md`, PRD);
  w(`${run}/plan.md`, PLAN);
  w(`${run}/state.json`, JSON.stringify({ run_id: '2026-10-13-log-chat-questions', base: 'main' }));
  w('lib/questions.test.ts', [
    "describe('questions', () => {",
    "  it('AC-1.1 saves a question', () => {});",
    "  test.skip('AC-1.2 skipped for now', () => {});",
    "  it.each([[''], ['  ']])('AC-1.2 rejects %j', () => {});",
    "  it(\"AC-9.9 an ID from nowhere\", () => {});",
    "  expect(x).toBe('AC-2.1');",
    '});',
    '',
  ].join('\n'));
  appendFileSync(join(root, 'lib/old.test.ts'), "it('AC-2.1 new test in an old file', () => {});\n");
  g('add', '.');
  g('commit', '-q', '-m', 'work');
  w('app/history/page.test.tsx', 'test(`AC-1.2 AC-2.1 both at once`, () => {});\n');
  return { root, run };
}

test('ac-coverage counts only the tests added since the base', () => {
  const { root, run: folder } = repo();
  const r = run('ac-coverage.mjs', [folder], root);
  assert.equal(r.code, 0, r.out);
  const row = (id) => (r.out.match(new RegExp(`^\\| ${id.replace('.', '\\.')} \\| (.*) \\|$`, 'm')) || [])[1] || '';
  assert.match(r.out, /^# AC coverage · 2026-10-13-log-chat-questions$/m);
  assert.match(r.out, /Scope: tests added or changed since `main`/);
  assert.equal(row('AC-1.1'), '`lib/questions.test.ts:2`');
  assert.equal(row('AC-1.2'), '`app/history/page.test.tsx:1`, `lib/questions.test.ts:4`');
  assert.equal(row('AC-2.1'), '`app/history/page.test.tsx:1`, `lib/old.test.ts:2` · QA-only: the order needs real data in the store');
  assert.match(r.out, /^- Gaps: none$/m);
  assert.match(r.out, /^- Skipped, not counted: `lib\/questions.test.ts:3` \(AC-1\.2\)$/m);
  assert.match(r.out, /^- IDs not in this PRD: AC-9\.9 at `lib\/questions.test.ts:5`$/m);
  assert.match(r.out, /^- Older tests with AC IDs, outside the scope and not counted: 1$/m);
});

test('ac-coverage --all counts every test, and shows gaps', () => {
  const { root, run: folder } = repo();
  const all = run('ac-coverage.mjs', [folder, '--all'], root);
  assert.match(all.out, /^\| AC-1\.1 \| `lib\/old.test.ts:1`, `lib\/questions.test.ts:2` \|$/m);
  writeFileSync(join(root, folder, 'plan.md'), PLAN.replace('- AC-2.1 · the order needs real data in the store', 'None.'));
  rmSync(join(root, 'app'), { recursive: true });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'drop'], { cwd: root, stdio: 'ignore' });
  writeFileSync(join(root, 'lib/old.test.ts'), "it('AC-1.1 an older feature with the same ID', () => {});\n");
  const r = run('ac-coverage.mjs', [folder], root);
  assert.match(r.out, /^\| AC-2\.1 \| \*\*none\*\* \|$/m);
  assert.match(r.out, /^- Gaps: AC-2\.1$/m);
});

// --- preflight -------------------------------------------------------------------------------
// A repo that meets the contract, with fake gh and playwright-cli first in PATH.

const GH = `#!/bin/sh
case "$1" in
  --version) echo "gh version \${FAKE_GH_VERSION:-2.99.0} (2026-09-10)" ;;
  auth) if [ -n "$FAKE_GH_LOGGED_OUT" ]; then echo "You are not logged into any GitHub hosts." >&2; exit 1; fi ;;
esac
`;
const PLAYWRIGHT = `#!/bin/sh
echo "$PWD $*" >> "$FAKE_LOG"
if [ "$2" = open ]; then
  if [ -n "$FAKE_PW_FAIL" ]; then
    echo 'Error: Browser "chrome" is not installed; expected executable at /opt/google/chrome/chrome. Run \`playwright-cli install-browser chrome\` to install' >&2
    exit 1
  fi
  mkdir -p .playwright-cli && echo page > .playwright-cli/page.yml
fi
`;
const SCRIPTS = {
  dev: 'next dev', build: 'next build', lint: 'eslint .', typecheck: 'tsc --noEmit',
  test: 'vitest run', coverage: 'vitest run --coverage', verify: 'bash scripts/verify.sh',
};
const PREFLIGHT_CHECKS = ['scripts', 'env-local', 'coverage', 'qa-user', 'playwright', 'gh', 'team'];

function preflightRepo() {
  const root = mkdtempSync(join(tmpdir(), 'preflight-repo-'));
  const bin = mkdtempSync(join(tmpdir(), 'preflight-bin-'));
  const log = join(bin, 'calls.log');
  const w = (f, text) => {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    writeFileSync(join(root, f), text);
  };
  w('package.json', JSON.stringify({ name: 'app', scripts: SCRIPTS }, null, 2));
  w('.env.local', 'SECRET_KEY=hunter2-never-printed\n');
  w('.gitignore', ['.env*', '!.env*.example', '.logs/', '.playwright-cli/', ''].join('\n'));
  w('vitest.config.mts', "export default { test: { coverage: { thresholds: {\n  lines: 80, statements: 80, functions: 85, branches: 75,\n  'lib/**': { lines: 10 }, // per glob, not counted\n} } } };\n");
  w('.claude/settings.json', JSON.stringify({
    permissions: { deny: ['Read(.env*)', 'Read(!.env*.example)'] },
    hooks: { PreToolUse: [{ matcher: 'Bash|Write|Edit|MultiEdit|NotebookEdit|Read|Grep|Agent', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR"/.claude/hooks/guard.mjs' }] }] },
  }, null, 2));
  w('.claude/hooks/guard.mjs', '// the guard\n');
  for (const a of ['team-lead', 'architect', 'engineer', 'qa']) w(`.claude/agents/${a}.md`, `# ${a}\n`);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  g('init', '-q', '-b', 'main');
  g('add', '-A');
  g('commit', '-q', '-m', 'init');
  for (const [name, body] of [['gh', GH], ['playwright-cli', PLAYWRIGHT]]) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
  const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, FAKE_LOG: log, QA_USER_EMAIL: 'qa@example.com', QA_USER_PASSWORD: 'pw-never-printed' };
  for (const k of ['FAKE_GH_VERSION', 'FAKE_GH_LOGGED_OUT', 'FAKE_PW_FAIL']) delete env[k];
  return { root, log, env, w, g };
}

function preflight(cwd, env) {
  try {
    const out = execFileSync(process.execPath, [join(HERE, 'preflight.mjs')], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: `${e.stdout || ''}${e.stderr || ''}` };
  }
}

test('preflight passes a repo that meets the contract, and leaves nothing behind', () => {
  const { root, log, env, g } = preflightRepo();
  const r = preflight(root, env);
  assert.equal(r.code, 0, r.out);
  assert.equal(r.out.trim(), `PASS · 7 checks: ${PREFLIGHT_CHECKS.join(', ')}`);
  const calls = readFileSync(log, 'utf8').trim().split('\n');
  assert.equal(calls.length, 2, calls.join('\n'));
  assert.match(calls[0], /\/\.logs\/preflight-playwright -s=preflight-\d+ open about:blank$/);
  assert.match(calls[1], /\/\.logs\/preflight-playwright -s=preflight-\d+ close$/);
  assert.equal(existsSync(join(root, '.logs/preflight-playwright')), false);
  assert.equal(existsSync(join(root, '.playwright-cli')), false);
  assert.equal(g('status', '--porcelain'), '');
});

test('preflight passes the repo config to Playwright CLI', () => {
  const { root, log, env, w } = preflightRepo();
  w('.playwright/cli.config.json', '{}\n');
  assert.equal(preflight(root, env).code, 0);
  assert.match(readFileSync(log, 'utf8'), / open about:blank --config=\/.*\/\.playwright\/cli\.config\.json$/m);
});

test('preflight reports each problem with its fix, and never prints secrets', () => {
  const { root, env, w, g } = preflightRepo();
  const { verify, ...rest } = SCRIPTS;
  w('package.json', JSON.stringify({ scripts: { ...rest, test: 'vitest --watch' } }));
  w('.env.local', '');
  w('.gitignore', '.env*\n.logs/\n');
  w('.playwright-cli/old.yml', 'page\n');
  g('add', '-A');
  g('commit', '-q', '-m', 'oops');
  w('vitest.config.mts', 'export default { test: { coverage: { thresholds: { lines: 70, statements: 80, functions: 80 } } } };\n');
  w('.claude/settings.json', '{}');
  rmSync(join(root, '.claude/agents/qa.md'));
  delete env.QA_USER_PASSWORD;
  Object.assign(env, { FAKE_GH_VERSION: '2.98.1', FAKE_GH_LOGGED_OUT: '1', FAKE_PW_FAIL: '1' });
  const r = preflight(root, env);
  assert.equal(r.code, 1, r.out);
  assert.deepEqual(failed(r.out), [...PREFLIGHT_CHECKS].sort());
  for (const re of [
    /^FAIL scripts: package.json has no "verify" script\. Add it/m,
    /^FAIL scripts: "test" runs in watch mode \(`vitest --watch`\)/m,
    /^FAIL env-local: \.env\.local is empty\. Create it/m,
    /^FAIL coverage: vitest\.config\.mts: coverage thresholds below the contract \(lines 70, branches not set\)/m,
    /^FAIL qa-user: QA_USER_PASSWORD is not set in this session\. .* then start a new Claude Code session\.$/m,
    /^FAIL playwright: \.gitignore doesn't cover \.playwright-cli\/.* Add the line `\.playwright-cli\/`/m,
    /^FAIL playwright: 1 file under \.playwright-cli\/ is committed\. Run `git rm -r --cached \.playwright-cli\/`/m,
    /^FAIL playwright: Playwright CLI can't open its browser: Browser "chrome" is not installed; .* Run `playwright-cli install-browser chrome` to install\.$/m,
    /^FAIL gh: gh 2\.98 is too old/m,
    /^FAIL gh: gh is not logged in to github\.com\. Run `gh auth login`\.$/m,
    /^FAIL team: the guard hook is not installed/m,
    /^FAIL team: \.claude\/settings\.json doesn't deny Read\(\.env\*\)/m,
    /^FAIL team: \.claude\/agents\/ has no qa\./m,
  ]) assert.match(r.out, re);
  assert.equal(r.out.includes('qa@example.com'), false);
});

test('preflight: tools that are not installed, and a run worktree without .env.local', () => {
  const { root, env, g } = preflightRepo();
  const bin = mkdtempSync(join(tmpdir(), 'preflight-git-only-'));
  const git = process.env.PATH.split(delimiter).map((d) => join(d, 'git')).find((p) => existsSync(p));
  symlinkSync(git, join(bin, 'git'));
  g('worktree', 'add', '-q', '.claude/worktrees/2026-10-17-x');
  delete env.QA_USER_EMAIL;
  delete env.QA_USER_PASSWORD;
  const r = preflight(join(root, '.claude/worktrees/2026-10-17-x'), { ...env, PATH: bin });
  assert.deepEqual(failed(r.out), ['env-local', 'gh', 'playwright', 'qa-user']);
  assert.match(r.out, /^FAIL env-local: \.env\.local is missing in this worktree\. Copy it from the main checkout, .* and resume the run\.$/m);
  assert.match(r.out, /^FAIL qa-user: QA_USER_EMAIL and QA_USER_PASSWORD are not set in this session\. .* and resume the run\.$/m);
  assert.match(r.out, /^FAIL gh: gh is not installed\./m);
  assert.match(r.out, /^FAIL playwright: Playwright CLI is not installed\./m);
  assert.equal(r.out.includes('hunter2'), false);
});

test('preflight: other ways of writing the thresholds and the ignore line', () => {
  const { root, env, w } = preflightRepo();
  const failing = () => failed(preflight(root, env).out);
  rmSync(join(root, 'vitest.config.mts'));
  w('vite.config.ts', "export default { test: { coverage: { thresholds: { 100: true } } } };\n");
  w('.gitignore', '.env*\n.logs/\n/.playwright-cli\n');
  assert.deepEqual(failing(), []);
  w('vite.config.ts', 'export default { test: { coverage: { thresholds: { lines: 90 /* , branches: 75 */ } } } };\n');
  assert.deepEqual(failing(), ['coverage']);
  w('vite.config.ts', 'export default { test: { coverage: {} } };\n');
  assert.match(preflight(root, env).out, /^FAIL coverage: vite\.config\.ts sets no coverage thresholds/m);
  rmSync(join(root, 'vite.config.ts'));
  assert.match(preflight(root, env).out, /^FAIL coverage: no vitest\.config\.\* at the repo root/m);
});

test('preflight exits 2 outside the repo root', () => {
  const { root, env } = preflightRepo();
  const sub = preflight(join(root, '.claude'), env);
  assert.equal(sub.code, 2);
  assert.match(sub.out, /^ERROR: run it from the repo root/m);
  const none = preflight(mkdtempSync(join(tmpdir(), 'preflight-none-')), env);
  assert.equal(none.code, 2);
  assert.match(none.out, /^ERROR: not inside a git repository/m);
});
