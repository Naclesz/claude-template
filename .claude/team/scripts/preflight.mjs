#!/usr/bin/env node
// preflight: the repo contract, checked mechanically at intake (TEAM.md §5.2 and §11), before the
// Architect spends tokens on a plan. Each failure says how to fix it, so nobody has to read the
// contract during a run. A green base is not checked here: the Lead runs `npm run verify` next.
//
// Usage: node .claude/team/scripts/preflight.mjs, from the repo root: the run's worktree, or the
// main checkout when you prepare a repo.
// Output: "PASS · N checks: …", or one FAIL line per problem, each with its fix, and a last FAILED
// line with the failing checks. Exit 0 on pass, 1 on failure, 2 if it can't run.
// It never opens .env files or .claude/settings.local.json, and never prints the QA credentials.
import { existsSync, statSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readText, readJson, fatal, report } from './lib.mjs';

const fails = [];
const add = (check, msg) => fails.push({ check, msg });
const names = [];
const check = (name, fn) => {
  names.push(name);
  fn();
};

/** Runs a command without a shell. `code` is null when it could not start or timed out. */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000, maxBuffer: 64 << 20, ...opts });
  return {
    code: r.error ? null : r.status,
    missing: r.error?.code === 'ENOENT',
    timedOut: r.error?.code === 'ETIMEDOUT',
    stdout: r.stdout || '',
    out: `${r.stdout || ''}${r.stderr || ''}`,
  };
}

// The repo root, and whether this is a run's worktree.
const prefix = run('git', ['rev-parse', '--show-prefix']);
if (prefix.missing) fatal('git is not installed.');
if (prefix.code !== 0) fatal('not inside a git repository. Run it from the repo root.');
if (prefix.stdout.trim() !== '') fatal('run it from the repo root, not from a subfolder.');
const gitDirs = run('git', ['rev-parse', '--git-dir', '--git-common-dir']).stdout.trim().split('\n');
const inWorktree = gitDirs.length === 2 && resolve(gitDirs[0]) !== resolve(gitDirs[1]);

// --- Commands --------------------------------------------------------------------------------

const COMMANDS = ['dev', 'build', 'lint', 'typecheck', 'test', 'coverage', 'verify'];
const WATCH = /(^|\s)--watch(All)?(?=\s|$|=true)|\bvitest\s+(watch|dev)\b/;

check('scripts', () => {
  const pkg = readJson('package.json');
  if (!pkg) {
    add('scripts', 'no valid package.json at the repo root. Add one with the commands of the repo contract (CLAUDE.md, Commands).');
    return;
  }
  const scripts = pkg.scripts || {};
  const missing = COMMANDS.filter((n) => typeof scripts[n] !== 'string' || !scripts[n].trim());
  if (missing.length) {
    const list = missing.map((n) => `"${n}"`).join(', ');
    add('scripts', `package.json has no ${list} script. Add ${missing.length > 1 ? 'them' : 'it'} as the repo contract describes (CLAUDE.md, Commands).`);
  }
  for (const n of COMMANDS.filter((c) => c !== 'dev')) {
    if (typeof scripts[n] === 'string' && WATCH.test(scripts[n])) {
      add('scripts', `"${n}" runs in watch mode (\`${scripts[n]}\`). Make it a single run: the team's commands must end on their own.`);
    }
  }
});

// --- Environment -----------------------------------------------------------------------------

check('env-local', () => {
  let size = -1;
  try {
    size = statSync('.env.local').size; // only its size: the file is never opened
  } catch {
    // missing
  }
  if (size > 0) return;
  const state = size < 0 ? 'missing' : 'empty';
  add('env-local', inWorktree
    ? `.env.local is ${state} in this worktree. Copy it from the main checkout, check that .worktreeinclude lists it, and resume the run.`
    : `.env.local is ${state}. Create it from the env example with the real values; the app and QA need it.`);
});

// --- Tests -----------------------------------------------------------------------------------

const MIN = { lines: 80, statements: 80, functions: 80, branches: 75 };

check('coverage', () => {
  const fix = 'Set coverage.thresholds to at least lines 80, statements 80, functions 80 and branches 75 (repo contract, D2).';
  const file = ['vitest.config', 'vite.config']
    .flatMap((b) => ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map((e) => `${b}.${e}`))
    .find((f) => existsSync(f));
  if (!file) {
    add('coverage', `no vitest.config.* at the repo root. Add one; ${fix}`);
    return;
  }
  const src = readText(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const m = src.match(/\bthresholds\s*:\s*\{/);
  if (!m) {
    add('coverage', `${file} sets no coverage thresholds. ${fix}`);
    return;
  }
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  for (; i < src.length && depth; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
  }
  let body = src.slice(start, i - 1);
  while (/\{[^{}]*\}/.test(body)) body = body.replace(/\{[^{}]*\}/g, ''); // thresholds per glob don't count
  const all100 = /(^|[\s,])['"]?100['"]?\s*:\s*true\b/.test(body);
  const low = [];
  for (const [k, min] of Object.entries(MIN)) {
    const v = body.match(new RegExp(`\\b${k}['"]?\\s*:\\s*(\\d+(?:\\.\\d+)?)\\b`));
    const n = v ? Number(v[1]) : all100 ? 100 : null;
    if (n === null || n < min) low.push(`${k} ${n ?? 'not set'}`);
  }
  if (low.length) add('coverage', `${file}: coverage thresholds below the contract (${low.join(', ')}). ${fix}`);
});

// --- QA --------------------------------------------------------------------------------------

check('qa-user', () => {
  const missing = ['QA_USER_EMAIL', 'QA_USER_PASSWORD'].filter((k) => !(process.env[k] || '').trim());
  if (!missing.length) return;
  add('qa-user', `${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not set in this session. Put the QA user's credentials in the "env" block of .claude/settings.local.json in the main checkout, then start a new Claude Code session${inWorktree ? ' and resume the run' : ''}.`);
});

check('playwright', () => {
  // QA's snapshots land in .playwright-cli/ of the folder it runs in: git must ignore that folder.
  // Only the repo's own ignore files count: a global ignore file doesn't travel with the repo.
  const ignored = run('git', ['-c', 'core.excludesFile=/dev/null', 'check-ignore', '--no-index', '-q', '--', '.playwright-cli/x.yml']);
  if (ignored.code !== 0) {
    add('playwright', ".gitignore doesn't cover .playwright-cli/, where Playwright CLI saves QA's snapshots. Add the line `.playwright-cli/` and commit it.");
  }
  const committed = run('git', ['ls-files', '-z']).stdout.split('\0').filter((f) => /^\.playwright-cli\//i.test(f));
  if (committed.length) {
    add('playwright', `${committed.length} ${committed.length > 1 ? 'files' : 'file'} under .playwright-cli/ ${committed.length > 1 ? 'are' : 'is'} committed. Run \`git rm -r --cached .playwright-cli/\` and commit.`);
  }

  // Opens and closes the browser QA will use, headless, in a scratch folder under .logs/, so its
  // output files don't land in the repo.
  let dir = '.logs/preflight-playwright';
  try {
    mkdirSync(dir, { recursive: true });
  } catch {
    dir = mkdtempSync(join(tmpdir(), 'preflight-playwright-'));
  }
  const session = `-s=preflight-${process.pid}`;
  const config = existsSync('.playwright/cli.config.json') ? [`--config=${resolve('.playwright/cli.config.json')}`] : [];
  try {
    const r = run('playwright-cli', [session, 'open', 'about:blank', ...config], { cwd: dir, timeout: 90_000 });
    if (r.missing) {
      add('playwright', 'Playwright CLI is not installed. Run `npm install -g @playwright/cli@latest`; QA drives the browser with it.');
    } else if (r.code !== 0) {
      const notInstalled = r.out.match(/Browser "[^"\n]+" is not installed[^\n]*/);
      const error = r.out.match(/^\w*Error\w*: (.+)$/m);
      const browserLog = r.out.match(/Browser logs:\s*\n\s*(\S[^\n]*)/);
      const why = notInstalled
        ? notInstalled[0]
        : [error?.[1], browserLog?.[1]].filter(Boolean).join(' · ') || (r.timedOut ? 'no answer in 90 s' : `exit code ${r.code}`);
      add('playwright', `Playwright CLI can't open its browser: ${why.trim().slice(0, 240).replace(/[.!\s]+$/, '')}${notInstalled ? '' : '. Run `playwright-cli open about:blank` in a terminal to see the whole error'}.`);
    }
  } finally {
    run('playwright-cli', [session, 'close'], { cwd: dir, timeout: 30_000 });
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // A leftover scratch folder is harmless: .logs/ is ignored.
    }
  }
});

// --- GitHub ----------------------------------------------------------------------------------

check('gh', () => {
  const v = run('gh', ['--version']);
  if (v.missing) {
    add('gh', 'gh is not installed. Install it (`brew install gh`) and run `gh auth login`.');
    return;
  }
  const m = v.stdout.match(/gh version (\d+)\.(\d+)/);
  if (!m) add('gh', "can't read the gh version. Run `gh --version` to check the install.");
  else if (Number(m[1]) < 2 || (Number(m[1]) === 2 && Number(m[2]) < 99)) {
    add('gh', `gh ${m[1]}.${m[2]} is too old: QA attaches screenshots with \`gh pr comment --attach\`, which needs 2.99 or later. Run \`brew upgrade gh\`.`);
  }
  const a = run('gh', ['auth', 'status', '--hostname', 'github.com']);
  if (a.timedOut) add('gh', '`gh auth status` got no answer in 30 s. Check the network and run it again.');
  else if (a.code !== 0) add('gh', 'gh is not logged in to github.com. Run `gh auth login`.');
});

// --- Installed by the agent team -------------------------------------------------------------

const GUARDED = ['Bash', 'Read', 'Grep', 'Write', 'Edit', 'Agent'];

/** True when a hook matcher applies to the tool: empty or "*" match every tool; otherwise a regex. */
function matches(matcher, tool) {
  if (matcher === undefined || matcher === '' || matcher === '*') return true;
  try {
    return new RegExp(`^(?:${matcher})$`).test(tool);
  } catch {
    return matcher === tool;
  }
}

check('team', () => {
  const settings = readJson('.claude/settings.json');
  const entries = (settings?.hooks?.PreToolUse || []).filter((e) => (e.hooks || []).some((h) => /guard\.mjs/.test(h.command || '')));
  if (!existsSync('.claude/hooks/guard.mjs') || !entries.length) {
    add('team', 'the guard hook is not installed. Copy .claude/hooks/guard.mjs and the PreToolUse entry of .claude/settings.json from claude-template.');
  } else {
    const open = GUARDED.filter((t) => !entries.some((e) => matches(e.matcher, t)));
    if (open.length) add('team', `the guard hook doesn't cover ${open.join(', ')}. Use the PreToolUse matcher of claude-template's .claude/settings.json.`);
  }
  if (!(settings?.permissions?.deny || []).includes('Read(.env*)')) {
    add('team', ".claude/settings.json doesn't deny Read(.env*). Copy the deny rules from claude-template.");
  }
  const agents = ['team-lead', 'architect', 'engineer', 'qa'].filter((a) => !existsSync(`.claude/agents/${a}.md`));
  if (agents.length) add('team', `.claude/agents/ has no ${agents.join(', ')}. Copy the agent definitions from claude-template.`);
});

process.exit(report(fails, `PASS · ${names.length} checks: ${names.join(', ')}`));
