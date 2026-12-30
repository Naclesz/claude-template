#!/usr/bin/env node
// guard.selftest.mjs · Tests for guard.mjs: node .claude/hooks/guard.selftest.mjs
// Builds a fake repo in a temporary folder and checks the guard's decision for the commands the
// team's definitions run (they must be allowed), for what each role may never do (denied) and for
// commands the guard leaves to Claude Code (no decision). Exits 0 when every case passes.

import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decide, LAUNCH_LOG } from './guard.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ID = '2026-10-20-demo';
const RUN = `docs/specs/${ID}`;

const made = [];
function makeRepo(state = {}) {
  const root = mkdtempSync(join(tmpdir(), 'guard-'));
  made.push(root);
  for (const d of ['.git', '.logs', 'src/lib', '.claude/team/templates', RUN]) mkdirSync(join(root, d), { recursive: true });
  const s = { run_id: ID, status: 'IMPLEMENTING', base: 'main', branch: `agent/${ID}`, pr: 12, limits: { agent_launches: 3 }, ...state };
  writeFileSync(join(root, RUN, 'state.json'), JSON.stringify(s));
  writeFileSync(join(root, '.env.local'), 'SECRET=1\n');
  writeFileSync(join(root, '.env.local.example'), 'SECRET=\n');
  writeFileSync(join(root, '.claude/settings.local.json'), '{}\n');
  return root;
}

let root = makeRepo();
let failures = 0;
let count = 0;

function run(role, tool, value, extra = {}) {
  const tool_input =
    tool === 'Bash'
      ? { command: value }
      : tool === 'Agent'
        ? { subagent_type: 'engineer', prompt: 'x', ...value }
        : tool === 'Grep'
          ? { pattern: 'x', ...value }
          : { file_path: value };
  const input = { tool_name: tool, tool_input, cwd: extra.cwd ?? root, hook_event_name: 'PreToolUse' };
  if (role) input.agent_type = role;
  return decide(input);
}

function check(role, tool, value, expected, label) {
  count++;
  const r = run(role, tool, value);
  const got = r === null ? 'none' : r.decision;
  if (got !== expected) {
    failures++;
    const shown = typeof value === 'string' ? value : JSON.stringify(value);
    console.log(`FAIL ${label ?? ''}\n  role=${role ?? 'human'} tool=${tool} expected=${expected} got=${got}${r ? ` (${r.reason})` : ''}\n  ${shown.replace(/\n/g, '\n  ')}`);
  }
}

const allow = (role, cmds) => cmds.forEach((c) => check(role, 'Bash', c, 'allow', 'runbook command'));
const denyB = (role, cmds) => cmds.forEach((c) => check(role, 'Bash', c, 'deny', 'violation'));
const none = (role, cmds) => cmds.forEach((c) => check(role, 'Bash', c, 'none', 'left to Claude Code'));
const write = (role, paths, expected) => paths.forEach((p) => check(role, 'Write', join(root, p), expected, 'write'));

// ---------------------------------------------------------------- team-lead (team-lead.md)

allow('team-lead', [
  `node .claude/team/scripts/dor-check.mjs ${RUN}/prd.md`,
  `git ls-files ${RUN}/prd.md && git status --porcelain -- ${RUN}`,
  'git rev-parse --abbrev-ref HEAD',
  'mkdir -p .logs',
  `cp .claude/team/templates/state.json .claude/team/templates/progress.md ${RUN}/`,
  'npm ci > .logs/npm-ci.log 2>&1',
  'node .claude/team/scripts/preflight.mjs',
  'npm run verify > .logs/verify.log 2>&1',
  `printf '%s %s\\n' "$(date -u +%Y-%m-%dT%H:%MZ)" 'IMPLEMENTING engineer T2 launched' >> ${RUN}/progress.md`,
  `printf '%s %s\\n' "$(date -u +%Y-%m-%dT%H:%MZ)" 'IMPLEMENTING engineer T2 BLOCKED_TECH needs="SUPABASE_URL missing in .env.local"' >> ${RUN}/progress.md`,
  `node .claude/team/scripts/plan-lint.mjs ${RUN}`,
  `node .claude/team/scripts/plan-lint.mjs ${RUN} --hash`,
  `node .claude/team/scripts/plan-lint.mjs ${RUN} --check 2140:9f2c4e1a5b3d7c08`,
  `node .claude/team/scripts/ac-coverage.mjs ${RUN} > .logs/ac-coverage.txt`,
  'git log -1 --format=%s',
  "git status --porcelain -- . ':!docs/specs' ':!.claude/team'",
  `git add ${RUN} .claude/team/plan-checklist.md && git commit -m "docs(run): plan approved"`,
  `git push origin HEAD:agent/${ID}`,
  `gh pr create --draft --base main --head agent/${ID} --title "feat: Log chat questions" --body-file .logs/pr-body.md`,
  'gh pr edit 12 --body-file .logs/pr-body.md',
  'gh pr ready 12',
  'gh pr comment 12 --body-file .logs/blocked.md',
  'lsof -ti tcp:3100',
  'lsof -ti tcp:3100 | xargs kill',
  'git merge --no-edit main',
  `grep -n "^#### R1-" ${RUN}/review.md`,
  `tail -n 5 ${RUN}/progress.md`,
  `cd ${RUN} && printf 'x\\n' >> progress.md`,
]);
write('team-lead', [`${RUN}/state.json`, `${RUN}/progress.md`, `${RUN}/retro.md`, '.logs/pr-body.md', '.claude/team/plan-checklist.md'], 'none');
write('team-lead', ['src/app/page.tsx', `${RUN}/plan.md`, `${RUN}/prd.md`, '.claude/settings.json', '.env.local'], 'deny');
denyB('team-lead', [
  'git push origin HEAD:main',
  `git push --force origin HEAD:agent/${ID}`,
  `git push origin HEAD:agent/${ID} --force`,
  'git push origin HEAD:agent/another-run',
  `git push origin +HEAD:agent/${ID}`,
  'git -C . push origin HEAD:main',
  'gh pr merge 12 --squash',
  'gh pr create --base main --title x --body-file .logs/pr-body.md',
  'gh api repos/x/y/pulls/12/merge -X PUT',
  'git checkout main',
  'git merge --no-edit feature-x',
  'git reset --hard HEAD~1',
  'cat .env.local',
  'echo $QA_USER_PASSWORD',
  'printenv',
  'cp .claude/team/templates/state.json src/',
  `echo ok > ${RUN}/plan.md`,
  'rm -r ../other-repo',
  'npm run dev',
]);
none('team-lead', ['npm install zod', 'curl https://example.com', `awk '{ system("rm x") }' x`, 'npm run lint -- --fix', 'npm test -- -u']);
allow('team-lead', ['awk "{print}" x']);

// ---------------------------------------------------------------- architect (architect.md)

allow('architect', [
  `node .claude/team/scripts/plan-lint.mjs ${RUN}`,
  "git diff --stat main...HEAD -- . ':!docs/specs' ':!.claude/team'",
  'git diff main...HEAD -- src/lib/questions.ts',
  `cat >> ${RUN}/plan.md <<'EOF'\n### CL-2 · during implementation\n- Affects: T3\n- Decision: keep .env.local untouched; \`echo $(rm -rf /)\` is just text here\nEOF`,
  'ls src/lib',
  `sed -n '1,40p' src/lib/questions.ts`,
]);
write('architect', [`${RUN}/plan.md`, `${RUN}/review.md`], 'none');
write('architect', ['src/lib/x.ts', `${RUN}/state.json`, `${RUN}/qa-report.md`, `${RUN}/prd.md`], 'deny');
denyB('architect', [
  'git commit -m x',
  'git add src',
  "cat > src/x.ts <<'EOF'\nexport const x = 1\nEOF",
  'npm run dev',
  'gh pr view 12',
  'git push origin HEAD:agent/x',
]);

// ---------------------------------------------------------------- engineer (engineer.md)

allow('engineer', [
  'git status --porcelain',
  'npm test -- src/lib/questions.test.ts',
  'npm run typecheck && npm run lint',
  'npm test 2>&1 | tail -40',
  'npm run coverage',
  'git add src/lib/questions.ts src/lib/questions.test.ts && git commit -m "feat(T3): log chat questions"',
  'git commit --allow-empty -m "fix(F2): already fixed in a1b2c3d"',
  `git commit -m "$(cat <<'EOF'\nfeat(T3): log (chat) questions\n\nReads NEXT_PUBLIC_X; documented in .env.local.example, not .env.local\nEOF\n)"`,
  'git restore src/lib/questions.ts',
  'git restore --staged src/lib/questions.ts',
  'rm src/lib/tmp.ts',
  'mkdir -p src/lib/questions',
  'grep -rn "process.env" src/',
  'grep -rn ".env.local" src/',
  'set -euo pipefail; npm test',
  'CI=true npm test',
  'npx vitest run src/lib',
  'npx tsc --noEmit',
  'npm run lint -- --fix',
  "awk '/^### T3/,/^### T4/' docs/specs/x/plan.md",
  'wc -l src/lib/*.ts src/app/**/*.ts',
]);
allow('team-lead', ['lsof -ti tcp:3100 | xargs -r kill', 'jq -r .status .claude/worktrees/*/docs/specs/*/state.json']);
check('architect', 'Bash', 'grep -rn "AC-1\\." --include=*.test.ts .', 'allow', 'grep -r limited by --include');
denyB('engineer', ['cat ~/.config/gh/hosts.yml', 'head -3 /etc/hosts', 'wc -l < ~/.ssh/config', 'grep token ../../../.git/config']);
allow('engineer', ['cat src/lib/questions.ts > /dev/stdout', "grep -n '/api/' src/lib/questions.ts"]);
denyB('qa', [
  'curl -s -o /dev/null http://localhost:3100/api/admin/reset',
  'curl -s -o /dev/null -w @/etc/passwd http://localhost:3100',
  'npm run dev -- --hostname 0.0.0.0',
]);
allow('qa', ['npm run dev -- --port 3101 > .logs/qa-dev.log 2>&1 &']);
denyB('team-lead', ['gh pr edit 12 --base dev', 'gh pr edit 12 --body-file /etc/passwd', 'gh pr comment 12 --body-file .env.local']);
write('engineer', ['src/lib/questions.ts', 'src/lib/questions.test.ts', '.env.local.example', 'package.json', 'docs/kanban/features.json'], 'none');
write('engineer', [`${RUN}/plan.md`, `${RUN}/progress.md`, '.claude/settings.json', '.claude/hooks/guard.mjs', '.env.local', '.env', '.git/config', 'vitest.config.ts', 'eslint.config.mjs', 'tsconfig.json'], 'deny');
check('engineer', 'Write', '/tmp/outside.ts', 'deny', 'write outside the repo');
denyB('engineer', [
  `git push origin HEAD:agent/${ID}`,
  'git commit --amend -m x',
  'git commit --no-verify -m x',
  'git commit -nm x',
  'git switch main',
  'git stash',
  'git rebase main',
  'git add -f .env.local',
  'git add --force dist',
  'git restore .',
  `git restore ${RUN}/plan.md`,
  'npm run dev',
  'npm start',
  'rm -r ../other',
  'rm -rf ~/Documents',
  `rm ${RUN}/plan.md`,
  `cd docs && rm specs/${ID}/plan.md`,
  `git status; (cd src && rm a.ts); rm ${RUN}/plan.md`,
  'gh pr view 12',
  'sed -n 1p .env.local',
  'source .env.local',
  'cat ../../../.env.local',
  'cat .claude/settings.local.json',
  'X=$QA_USER_PASSWORD; echo ok',
  'echo "${QA_USER_EMAIL}"',
  'env',
  'export -p',
  "bash -c 'git push origin main'",
  'echo "$(git push --force)"',
  'cat /proc/self/environ',
  'echo x > .git/hooks/pre-commit',
  'cp .env.local /tmp/x',
  'playwright-cli open http://localhost:3100',
  'sudo rm -rf node_modules',
]);
none('engineer', [
  'npm install zod',
  'npx some-package',
  "sed -i 's/a/b/' src/x.ts",
  'rm src/lib/*.tmp',
  'curl https://api.example.com',
  'cd "$DIR" && rm x.ts',
  'PATH=/tmp/x:$PATH npm test',
  'echo "unclosed',
  'node scripts/check.js',
]);
denyB('engineer', [`for f in src/*.ts; do wc -l "$f"; done > /tmp/out.txt`]);
none('engineer', [`for f in src/lib/*.ts; do wc -l "$f"; done > .logs/lines.txt`]);

// ---------------------------------------------------------------- findings of the review (2026-10-15)

// Case: the Mac's file system ignores it.
write('engineer', [`Docs/Specs/${ID}/plan.md`, '.ENV.local', '.GIT/config', '.Claude/settings.json'], 'deny');
denyB('engineer', ['cat .ENV.LOCAL', 'cat .Claude/Settings.Local.json']);
// Indirect reads of secrets.
denyB('engineer', [
  'grep -rn "SUPABASE" .',
  'grep -R SUPABASE',
  'grep -rn --exclude=.env.local SUPABASE .',
  'rg --hidden SUPABASE',
  'cat .claude/*.json',
  'cat .e*',
  'head -5 < .env*',
]);
allow('engineer', [
  'grep -rn "SUPABASE" src/',
  "grep -rn --exclude='.env*' --exclude-dir=.claude SUPABASE .",
  'rg SUPABASE',
  'cat src/lib/*.ts',
]);
none('engineer', ['cat $(ls -a)', 'cat "$F"']);
check('engineer', 'Grep', { path: join(root, '.env.local') }, 'deny', 'Grep on a secret');
// The QA credentials.
denyB('engineer', [
  'jq -n env',
  "jq -n '$ENV'",
  'echo ${!QA_USER*}',
  'for v in "$QA_USER_PASSWORD"; do echo ok; done',
  `awk 'BEGIN{print ENVIRON["QA_USER_PASSWORD"]}'`,
]);
denyB('qa', ['playwright-cli snapshot "$QA_USER_EMAIL"', 'playwright-cli open "http://localhost:3100/?u=$QA_USER_EMAIL"']);
allow('qa', ['playwright-cli type e14 "$QA_USER_PASSWORD"']);
// Long-option prefixes, which git accepts.
denyB('engineer', ['git commit --no-verif -m x', 'git commit --am -m x', 'git add --fo dist', 'git commit -am x']);
check(undefined, 'Bash', 'git push --forc origin x', 'deny', 'force push, prefix');
// Writes through read commands.
none('engineer', ["sed -n '1w out.txt' src/x.ts", 'sed s/a/b/w src/x.ts', 'uniq a.txt b.txt']);
allow('engineer', ["sed -n '1,20p;40,45p' src/x.ts", "sed -n '/export/p' src/x.ts"]);
// The browser.
denyB('qa', [
  'playwright-cli open https://xyz.supabase.co/dashboard',
  `playwright-cli eval "fetch('/api/questions')"`,
  'playwright-cli screenshot --filename=src/app/shot.png',
  'playwright-cli screenshot --filename /tmp/shot.png',
]);
// Natural variants that must not end a run.
allow('team-lead', ['kill $(lsof -ti tcp:3100)']);
allow('qa', [
  'kill $(lsof -ti tcp:3100)',
  'curl -sI http://localhost:3100',
  'curl -fsS localhost:3100',
  'curl -so /dev/null http://localhost:3100/login',
  "curl -s -o /dev/null -w '%{http_code}' http://localhost:3100",
]);
denyB('qa', ['curl -so out.html http://localhost:3100', 'kill $(pgrep node)']);
allow('engineer', ['git -C . status', 'git checkout -- src/lib/questions.ts', 'git checkout HEAD -- src/lib/questions.ts', 'rm -r src/lib/tmpdir']);
denyB('engineer', ['git -C . commit -m x', 'rm -rf src/lib/tmpdir', 'rm -r -f src/lib/tmpdir', `git checkout -- ${RUN}/plan.md`]);
// The run's own folder, branch and PR.
write('architect', ['docs/specs/2026-09-01-older/plan.md'], 'deny');
write('team-lead', ['docs/specs/2026-09-01-older/progress.md'], 'deny');
denyB('engineer', ['git add -A', 'git add .', 'git add -u']);
denyB('team-lead', [
  'git add -A',
  'git add src/lib/questions.ts',
  'gh pr create --draft --base develop --title x --body-file .logs/pr-body.md',
  'gh pr create --draft --head feature-x --title x --body-file .logs/pr-body.md',
  'gh pr ready 99',
]);
allow('team-lead', [
  `node "$CLAUDE_PROJECT_DIR"/.claude/team/scripts/dor-check.mjs ${RUN}/prd.md`,
  `node ${root}/.claude/team/scripts/plan-lint.mjs ${RUN}`,
  `git add ${RUN}/progress.md ${RUN}/retro.md`,
  'gh pr ready #12',
]);

// ---------------------------------------------------------------- qa (qa.md)

allow('qa', [
  'gh pr view 12 --json body -q .body',
  'PORT=3100 nohup npm run dev > .logs/qa-dev.log 2>&1 &\nfor i in $(seq 60); do curl -s -o /dev/null http://localhost:3100 && break; sleep 2; done',
  'tail -n 30 .logs/qa-dev.log',
  'playwright-cli --help',
  'playwright-cli open http://localhost:3100/login && playwright-cli snapshot',
  'playwright-cli fill e12 "$QA_USER_EMAIL" && playwright-cli fill e14 "$QA_USER_PASSWORD" && playwright-cli click e16',
  'mkdir -p .logs/qa/round-1',
  'playwright-cli screenshot --filename=.logs/qa/round-1/q1-1.png',
  'playwright-cli resize 375 812 && playwright-cli screenshot --filename=.logs/qa/round-1/mobile.png',
  'lsof -ti tcp:3100 | xargs kill',
  'gh pr comment 12 --body-file .logs/qa/round-1/comment.md --attach .logs/qa/round-1/q1-1.png --attach .logs/qa/round-1/mobile.png',
]);
write('qa', [`${RUN}/qa-report.md`, '.logs/qa/round-1/comment.md'], 'none');
write('qa', ['src/app/page.tsx', `${RUN}/plan.md`, `${RUN}/review.md`, `${RUN}/prd.md`], 'deny');
check('qa', 'Read', join(root, '.env.local'), 'deny', 'read a secret');
check('qa', 'Read', join(root, '.claude/settings.local.json'), 'deny', 'read a secret');
check('qa', 'Read', join(root, '.env.local.example'), 'none', 'read an example env file');
denyB('qa', [
  'curl https://xyz.supabase.co/rest/v1/questions',
  'curl -X POST http://localhost:3100/api/questions',
  'curl -s http://localhost:3100@evil.example.com',
  'node scripts/invite.ts',
  'npx tsx scripts/invite.ts',
  'wget http://localhost:3100',
  'git commit -m x',
  'gh pr edit 12 --body x',
  'gh pr merge 12',
  'echo $QA_USER_PASSWORD',
  'cat .claude/settings.local.json',
  'kill -9 -1',
  'npm start',
]);

// ---------------------------------------------------------------- the Agent tool (launch budget, TEAM.md §7)

delete process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS;
check('team-lead', 'Agent', {}, 'deny', 'Lead started without CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1');
process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS = '1';
check('team-lead', 'Agent', {}, 'allow', 'launch 1');
check('team-lead', 'Agent', { model: 'opus' }, 'deny', 'model passed');
check('team-lead', 'Agent', { isolation: 'worktree' }, 'deny', 'isolation passed');
check('team-lead', 'Agent', { run_in_background: true }, 'deny', 'background launch');
check('team-lead', 'Agent', {}, 'allow', 'launch 2');
check('team-lead', 'Agent', {}, 'allow', 'launch 3');
check('team-lead', 'Agent', {}, 'deny', 'launch 4 over a limit of 3');
check('engineer', 'Agent', {}, 'deny', 'subagent launching');
{
  const lines = readFileSync(join(root, LAUNCH_LOG), 'utf8').split('\n').filter(Boolean).length;
  count++;
  if (lines !== 3) {
    failures++;
    console.log(`FAIL launch log has ${lines} lines, expected 3`);
  }
}
for (const status of ['BLOCKED', 'READY']) {
  root = makeRepo({ status });
  check('team-lead', 'Agent', {}, 'deny', `launch while ${status}`);
}
root = makeRepo({ limits: {} });
check('team-lead', 'Agent', {}, 'allow', 'default limit');
root = mkdtempSync(join(tmpdir(), 'guard-norun-'));
made.push(root);
mkdirSync(join(root, '.git'));
check('team-lead', 'Agent', {}, 'deny', 'launch outside a run');
check('team-lead', 'Bash', 'git push origin HEAD:agent/x', 'deny', 'push outside a run');

// ---------------------------------------------------------------- outside the team (the old git-push-guard)

root = makeRepo();
for (const role of [undefined, 'Explore']) {
  check(role, 'Bash', 'git push origin main', 'ask', 'push asks');
  check(role, 'Bash', 'git status && git push', 'ask', 'push in a chain asks');
  check(role, 'Bash', "bash -c 'git push'", 'ask', 'push inside bash -c asks');
  check(role, 'Bash', 'git push --force origin x', 'deny', 'force push');
  check(role, 'Bash', 'git push -uf origin x', 'deny', 'force push, short flags');
  check(role, 'Bash', 'git push origin +main', 'deny', 'force push, + refspec');
  check(role, 'Bash', 'git push --force-with-lease', 'deny', 'force with lease');
  check(role, 'Bash', 'npm test', 'none', 'normal command');
  check(role, 'Write', join(root, 'src/x.ts'), 'none', 'normal write');
  check(role, 'Read', join(root, '.env.local'), 'none', 'reads are left to settings.json');
}

// ---------------------------------------------------------------- the hook contract (stdin → stdout)

function hook(input) {
  return spawnSync(process.execPath, [join(here, 'guard.mjs')], { input: JSON.stringify(input), encoding: 'utf8' });
}
{
  const p = hook({ tool_name: 'Bash', agent_type: 'engineer', cwd: root, tool_input: { command: 'gh pr view 1' } });
  const out = JSON.parse(p.stdout || '{}').hookSpecificOutput;
  count++;
  if (p.status !== 0 || out?.permissionDecision !== 'deny' || out?.hookEventName !== 'PreToolUse' || !out?.permissionDecisionReason) {
    failures++;
    console.log(`FAIL hook output: status=${p.status} stdout=${p.stdout} stderr=${p.stderr}`);
  }
  const quiet = hook({ tool_name: 'Bash', cwd: root, tool_input: { command: 'npm test' } });
  count++;
  if (quiet.status !== 0 || quiet.stdout !== '') {
    failures++;
    console.log(`FAIL no decision must print nothing: status=${quiet.status} stdout=${quiet.stdout}`);
  }
  const bad = spawnSync(process.execPath, [join(here, 'guard.mjs')], { input: 'not json', encoding: 'utf8' });
  count++;
  if (bad.status !== 0 || bad.stdout !== '') {
    failures++;
    console.log(`FAIL invalid input must be ignored: status=${bad.status} stdout=${bad.stdout}`);
  }
  const log = readFileSync(join(root, '.logs/guard.log'), 'utf8');
  count++;
  if (!/ engineer Bash deny reason="guard: engineer never uses gh" \| gh pr view 1/.test(log)) {
    failures++;
    console.log(`FAIL guard.log line not found:\n${log}`);
  }
}

for (const dir of made) rmSync(dir, { recursive: true, force: true });
console.log(failures ? `FAILED: ${failures} of ${count} cases` : `PASS · ${count} cases`);
process.exit(failures ? 1 : 0);
