#!/usr/bin/env node
// guard.mjs · PreToolUse hook for the agent team (TEAM.md §2, §3 and §7; analysis R3 and R4).
// Registered once in .claude/settings.json for Bash, Write, Edit, MultiEdit, NotebookEdit, Read, Grep
// and Agent. Paths are compared without case, as the Mac's file system does.
//
// The role comes from the hook input's agent_type: team-lead, architect, engineer or qa.
// For a team role the guard:
//   - denies what the role may never do, with a reason the agent can report;
//   - allows, without a prompt, the commands the role's definition runs;
//   - says nothing about any other command, so Claude Code's own rules decide
//     (a prompt in an interactive run, a denial in an unattended one).
// Outside the team it only guards git push: it asks before every push and denies a force push.
// Deny and ask rules in settings.json still apply on top: a hook "allow" never overrides them.
//
// Team decisions are logged to .logs/guard.log. Plain Node 20 or later, no dependencies.

import { readFileSync, existsSync, statSync, readdirSync, appendFileSync, mkdirSync } from 'node:fs';
import { resolve, relative, dirname, basename, isAbsolute, sep, join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

export const ROLES = ['team-lead', 'architect', 'engineer', 'qa'];
export const DEFAULT_LAUNCH_LIMIT = 40; // TEAM.md §7; limits.agent_launches in state.json overrides it
export const LAUNCH_LOG = '.logs/agent-launches.log';
export const GUARD_LOG = '.logs/guard.log';

// ---------------------------------------------------------------------------------------------
// Who writes what (TEAM.md §2 and §3). Paths are relative to the repo (or worktree) root.
// Every team role may also write .logs/, which is ignored by git.

const RUN_DOCS = {
  'team-lead': ['state.json', 'state.json.tmp', 'progress.md', 'retro.md'],
  architect: ['plan.md', 'review.md'],
  qa: ['qa-report.md'],
};
const LEAD_FILES = ['.claude/team/plan-checklist.md'];
const OWNS = {
  'team-lead': 'state.json, progress.md and retro.md in the run folder, .claude/team/plan-checklist.md and .logs/',
  architect: 'plan.md and review.md in the run folder, and .logs/',
  engineer: 'code and tests: anything outside docs/specs/, .claude/ and .git/',
  qa: 'qa-report.md in the run folder, and .logs/',
};
// Proposal: the settings an Engineer must not change to make a check pass (engineer.md, Never).
const ENGINEER_LOCKED = /^(vitest\.config\.[cm]?[jt]s|eslint\.config\.[cm]?[jt]s|tsconfig(\.[\w-]+)?\.json)$/;

const RUN_FILE = /^docs\/specs\/([^/]+)\/([^/]+)$/;
const ENV_MENTION = /(^|[^\w.])(\.env[\w.-]*)/g;

/**
 * True when a path or word names a secret: a .env file other than *.example, or settings.local.json.
 * Case-insensitive, because the Mac's file system is.
 */
export function secretMention(text) {
  const t = text.toLowerCase();
  if (t.includes('settings.local.json')) return true;
  if (/\/proc\/\S*environ/.test(t)) return true;
  for (const m of t.matchAll(ENV_MENTION)) if (!m[2].endsWith('.example')) return true;
  return false;
}

/**
 * Why `role` may not write `rel` (a root-relative path, '' for the root, null outside it), or null if it may.
 * `runId` is the run of this worktree, or null before its state.json exists. Case-insensitive.
 */
export function writeReason(role, relPathArg, runId = null) {
  const rel = relPathArg === null ? null : relPathArg.toLowerCase();
  if (rel === null) return 'it is outside the repo (scratch output goes to .logs/)';
  if (rel === '') return 'it is the whole repo; name the files instead';
  if (rel === '.git' || rel.startsWith('.git/') || rel.includes('/.git/')) return 'it is inside .git/';
  if (secretMention(rel)) return 'it is a secret (.env files and .claude/settings.local.json)';
  if (rel === '.logs' || rel.startsWith('.logs/')) return null;
  if (role === 'engineer') {
    if (rel === 'docs/specs' || rel.startsWith('docs/specs/')) return 'run documents in docs/specs/ belong to other roles';
    if (rel === '.claude' || rel.startsWith('.claude/')) return '.claude/ holds the team configuration';
    if (ENGINEER_LOCKED.test(rel)) return 'lint, type and test settings never change to make a check pass';
    return null;
  }
  const run = rel.match(RUN_FILE);
  if (run && RUN_DOCS[role].includes(run[2])) {
    if (runId && run[1] !== runId.toLowerCase()) return `${role} writes only the documents of its own run, docs/specs/${runId}/`;
    return null;
  }
  if (role === 'team-lead' && LEAD_FILES.includes(rel)) return null;
  return `${role} writes only ${OWNS[role]}`;
}

// ---------------------------------------------------------------------------------------------
// Paths and the run

export function findRoot(cwd) {
  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir;
    const up = dirname(dir);
    if (up === dir) return resolve(cwd);
    dir = up;
  }
}

/** Root-relative path with forward slashes; '' for the root itself, null outside the root. */
export function relPath(root, base, path) {
  const r = relative(root, resolve(base, path));
  if (r === '') return '';
  if (r === '..' || r.startsWith('..' + sep) || isAbsolute(r)) return null;
  return r.split(sep).join('/');
}

/** The run in this worktree: the single docs/specs/[id]/state.json, whatever its status. */
function findRun(root) {
  const specs = join(root, 'docs', 'specs');
  if (!existsSync(specs)) return { error: 'there is no docs/specs/ here' };
  const runs = [];
  for (const id of readdirSync(specs)) {
    const file = join(specs, id, 'state.json');
    if (!existsSync(file)) continue;
    let state = null;
    try {
      state = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      return { error: `docs/specs/${id}/state.json is not valid JSON` };
    }
    runs.push({ id, state });
  }
  if (runs.length === 0) return { error: 'there is no run state here (docs/specs/*/state.json)' };
  if (runs.length > 1) return { error: `more than one run state here: ${runs.map((r) => r.id).join(', ')}` };
  return runs[0];
}

// ---------------------------------------------------------------------------------------------
// Shell parsing. A small parser for the commands agents write: quotes, escapes, operators,
// redirections, here-docs, $(…), `…`, <(…) and subshells. It never runs anything. What it can't
// follow goes to `complex`; then the guard may still deny, but it never allows.

const SEPARATORS = ['&&', '||', ';;', '|&', ';', '|', '&'];
const WORD_END = new Set([' ', '\t', '\n', ';', '&', '|', '<', '>', '(', ')']);

export function parseShell(src) {
  const st = { src, i: 0, cmds: [], complex: [], heredocs: [] };
  parseList(st, null);
  if (st.heredocs.length) consumeHeredocs(st);
  return { cmds: st.cmds, complex: st.complex };
}

function newCmd() {
  return { words: [], redirects: [] };
}

function parseList(st, term) {
  const s = st.src;
  let cmd = newCmd();
  const finish = () => {
    if (cmd.words.length || cmd.redirects.length) st.cmds.push(cmd);
    cmd = newCmd();
  };
  while (st.i < s.length) {
    const c = s[st.i];
    if (c === ' ' || c === '\t') {
      st.i++;
      continue;
    }
    if (c === '\\' && s[st.i + 1] === '\n') {
      st.i += 2;
      continue;
    }
    if (c === '\n') {
      finish();
      st.i++;
      consumeHeredocs(st);
      continue;
    }
    if (c === '#') {
      while (st.i < s.length && s[st.i] !== '\n') st.i++;
      continue;
    }
    if (term && c === term) {
      st.i++;
      finish();
      return;
    }
    if (c === ')') {
      st.complex.push('unbalanced )');
      st.i++;
      finish();
      continue;
    }
    if ((c === '<' || c === '>') && s[st.i + 1] === '(') {
      cmd.words.push(readWord(st));
      continue;
    }
    const op = SEPARATORS.find((o) => s.startsWith(o, st.i));
    if (op && !(op === '&' && s[st.i + 1] === '>')) {
      if (op === ';;') st.complex.push('case statement');
      st.i += op.length;
      finish();
      continue;
    }
    if (c === '(') {
      if (cmd.words.length) st.complex.push('function definition or unexpected (');
      st.i++;
      finish();
      st.cmds.push({ scope: 'open' });
      parseList(st, ')');
      st.cmds.push({ scope: 'close' });
      continue;
    }
    const rm = s.slice(st.i).match(/^(?:(\d+)|(&))?(>>|>\||>&|>|<<<|<<-|<<|<>|<&|<)/);
    if (rm) {
      st.i += rm[0].length;
      const opText = (rm[2] || '') + rm[3];
      if (opText === '>&' || opText === '<&') {
        const m = s.slice(st.i).match(/^\s*(\d+|-)(?=[\s;&|)<>]|$)/);
        if (m) {
          st.i += m[0].length;
          cmd.redirects.push({ op: opText, fd: true });
          continue;
        }
      }
      while (s[st.i] === ' ' || s[st.i] === '\t') st.i++;
      const w = readWord(st);
      if (!w) {
        st.complex.push(`redirection ${opText} without a target`);
        continue;
      }
      if (opText === '<<' || opText === '<<-') {
        const h = { delim: w.text, quoted: w.quoted, strip: opText === '<<-', vars: [] };
        st.heredocs.push(h);
        cmd.redirects.push({ op: '<<', heredoc: h });
      } else if (opText === '<<<') {
        cmd.redirects.push({ op: '<<<', data: w });
      } else {
        cmd.redirects.push({ op: opText, target: w });
      }
      continue;
    }
    const w = readWord(st);
    if (w) cmd.words.push(w);
    else {
      st.complex.push(`unexpected ${c}`);
      st.i++;
    }
  }
  if (term) st.complex.push(`missing ${term}`);
  finish();
}

function readWord(st) {
  const s = st.src;
  const start = st.i;
  const w = { text: '', raw: '', quoted: false, vars: new Set(), dynamic: false, glob: false };
  if (s[st.i] === '~' && (st.i + 1 >= s.length || s[st.i + 1] === '/' || WORD_END.has(s[st.i + 1]))) {
    w.text = homedir();
    st.i++;
  }
  while (st.i < s.length) {
    const c = s[st.i];
    if (WORD_END.has(c)) {
      if ((c === '<' || c === '>') && s[st.i + 1] === '(' && st.i === start) {
        st.i += 2;
        substitution(st, ')');
        w.dynamic = true;
        continue;
      }
      break;
    }
    if (c === '\\') {
      if (s[st.i + 1] === '\n') {
        st.i += 2;
        continue;
      }
      w.text += s[st.i + 1] ?? '';
      w.quoted = true;
      st.i += 2;
      continue;
    }
    if (c === "'") {
      const j = s.indexOf("'", st.i + 1);
      if (j < 0) {
        st.complex.push('unclosed quote');
        w.text += s.slice(st.i + 1);
        st.i = s.length;
        break;
      }
      w.text += s.slice(st.i + 1, j);
      w.quoted = true;
      st.i = j + 1;
      continue;
    }
    if (c === '$' && s[st.i + 1] === "'") {
      let j = st.i + 2;
      while (j < s.length && s[j] !== "'") {
        if (s[j] === '\\') {
          w.text += s[j + 1] ?? '';
          j += 2;
        } else w.text += s[j++];
      }
      if (j >= s.length) st.complex.push('unclosed quote');
      w.quoted = true;
      st.i = j + 1;
      continue;
    }
    if (c === '"') {
      st.i++;
      doubleQuoted(st, w);
      w.quoted = true;
      continue;
    }
    if (c === '$') {
      dollar(st, w);
      continue;
    }
    if (c === '`') {
      st.i++;
      substitution(st, '`');
      w.dynamic = true;
      continue;
    }
    if (c === '*' || c === '?' || c === '[' || c === '{') w.glob = true;
    w.text += c;
    st.i++;
  }
  if (st.i === start) return null;
  w.raw = s.slice(start, st.i);
  return w;
}

function doubleQuoted(st, w) {
  const s = st.src;
  while (st.i < s.length) {
    const c = s[st.i];
    if (c === '"') {
      st.i++;
      return;
    }
    if (c === '\\') {
      const n = s[st.i + 1];
      if (n === '\n') st.i += 2;
      else if (n !== undefined && '"\\$`'.includes(n)) {
        w.text += n;
        st.i += 2;
      } else {
        w.text += c;
        st.i++;
      }
      continue;
    }
    if (c === '$') {
      dollar(st, w);
      continue;
    }
    if (c === '`') {
      st.i++;
      substitution(st, '`');
      w.dynamic = true;
      continue;
    }
    w.text += c;
    st.i++;
  }
  st.complex.push('unclosed quote');
}

function dollar(st, w) {
  const s = st.src;
  const n = s[st.i + 1];
  if (n === '(' && s[st.i + 2] === '(') {
    const j = s.indexOf('))', st.i + 3);
    const body = j < 0 ? s.slice(st.i + 3) : s.slice(st.i + 3, j);
    if (/[$`]/.test(body)) st.complex.push('arithmetic with expansions');
    w.dynamic = true;
    st.i = j < 0 ? s.length : j + 2;
    return;
  }
  if (n === '(') {
    st.i += 2;
    substitution(st, ')');
    w.dynamic = true;
    return;
  }
  if (n === '{') {
    const j = s.indexOf('}', st.i + 2);
    const body = j < 0 ? s.slice(st.i + 2) : s.slice(st.i + 2, j);
    if (/[$`(]/.test(body)) st.complex.push('parameter expansion with commands');
    const name = body.match(/^[#!]?([A-Za-z_]\w*)/);
    if (name) w.vars.add(name[1]);
    w.dynamic = true;
    st.i = j < 0 ? s.length : j + 1;
    return;
  }
  const m = s.slice(st.i + 1).match(/^([A-Za-z_]\w*|[0-9@*#?$!-])/);
  if (m) {
    w.vars.add(m[1]);
    w.dynamic = true;
    st.i += 1 + m[1].length;
    return;
  }
  w.text += '$';
  st.i++;
}

function substitution(st, term) {
  st.cmds.push({ scope: 'open' });
  parseList(st, term);
  st.cmds.push({ scope: 'close' });
}

function consumeHeredocs(st) {
  const s = st.src;
  for (const h of st.heredocs) {
    let body = '';
    while (st.i < s.length) {
      let j = s.indexOf('\n', st.i);
      if (j < 0) j = s.length;
      let line = s.slice(st.i, j);
      st.i = Math.min(j + 1, s.length);
      if (h.strip) line = line.replace(/^\t+/, '');
      if (line === h.delim) break;
      body += line + '\n';
    }
    if (!h.quoted) {
      if (/\$\(|`/.test(body)) st.complex.push('unquoted here-doc with command substitution');
      h.vars = [...body.matchAll(/\$\{?([A-Za-z_]\w*)/g)].map((m) => m[1]);
    }
  }
  st.heredocs = [];
}

// ---------------------------------------------------------------------------------------------
// From a parsed command to argv

const LEADING_KEYWORDS = new Set(['!', '{', '}', 'then', 'do', 'else', 'elif', 'if', 'while', 'until']);
const CLOSING_KEYWORDS = new Set(['done', 'fi', 'esac', 'break', 'continue']);
const SAFE_VARS = new Set(['CI', 'TZ', 'NODE_ENV', 'FORCE_COLOR', 'NO_COLOR', 'PORT']);

function normalize(cmd) {
  const ws = cmd.words.slice();
  const bare = (w) => w && !w.quoted && !w.dynamic;
  while (ws.length && bare(ws[0]) && LEADING_KEYWORDS.has(ws[0].text)) ws.shift();
  while (ws.length && bare(ws[ws.length - 1]) && ws[ws.length - 1].text === '}') ws.pop();
  const out = { words: ws, argv: [], assigns: [], unsafeAssign: false, xargs: false };
  if (!ws.length) return { ...out, keywordOnly: true };
  if (bare(ws[0]) && CLOSING_KEYWORDS.has(ws[0].text)) return { ...out, keywordOnly: true };
  if (bare(ws[0]) && ws[0].text === 'for') return { ...out, keywordOnly: true };
  if (bare(ws[0]) && ['case', 'function', 'select', 'coproc'].includes(ws[0].text)) {
    return { ...out, complex: `${ws[0].text} is not supported` };
  }
  while (ws.length && /^[A-Za-z_]\w*=/.test(ws[0].raw)) {
    const w = ws.shift();
    const name = w.raw.split('=')[0];
    out.assigns.push(w);
    if (!SAFE_VARS.has(name)) out.unsafeAssign = true;
  }
  for (;;) {
    const a = ws[0] && bare(ws[0]) ? ws[0].text : null;
    if (a === 'nohup' || a === 'builtin' || a === 'noglob') ws.shift();
    else if (a === 'command' && ws[1] && !ws[1].text.startsWith('-')) ws.shift();
    else if (a === 'time') {
      ws.shift();
      if (ws[0]?.text === '-p') ws.shift();
    } else if (a === 'nice') {
      ws.shift();
      if (ws[0]?.text === '-n') ws.splice(0, 2);
      else if (/^-\d+$/.test(ws[0]?.text ?? '')) ws.shift();
    } else if (a === 'timeout') {
      ws.shift();
      while (ws[0]?.text.startsWith('-')) {
        const f = ws.shift().text;
        if (['-s', '-k', '--signal', '--kill-after'].includes(f)) ws.shift();
      }
      ws.shift();
    } else if (a === 'stdbuf') {
      ws.shift();
      while (ws[0]?.text.startsWith('-')) ws.shift();
    } else if (a === 'xargs' && ws[1]) {
      let k = 1;
      while (['-r', '--no-run-if-empty'].includes(ws[k]?.text)) k++;
      if (!ws[k] || ws[k].text.startsWith('-')) break;
      ws.splice(0, k);
      out.xargs = true;
    } else break;
  }
  out.words = ws;
  out.argv = ws.map((w) => w.text);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Per-command rules for team roles. Each returns { deny } or { allow: boolean }.

const ALLOW = { allow: true };
const UNKNOWN = { allow: false };
const deny = (reason) => ({ deny: reason });

const READ_ONLY = new Set([
  'cat', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'tr', 'echo', 'printf', 'pwd', 'ls', 'date',
  'sleep', 'seq', 'true', 'false', 'test', '[', '[[', 'basename', 'dirname', 'realpath', 'diff', 'jq',
  'grep', 'egrep', 'fgrep', 'rg', 'which', 'stat', 'nl', 'column', ':', 'find', 'sed', 'awk', 'tree',
]);
const GIT_READ = new Set([
  'status', 'log', 'diff', 'show', 'ls-files', 'rev-parse', 'merge-base', 'blame', 'grep', 'describe',
  'shortlog', 'cat-file', 'ls-tree', 'rev-list',
]);
const GIT_WRITE = {
  'team-lead': ['add', 'commit', 'merge', 'push'],
  engineer: ['add', 'commit', 'restore', 'rm', 'mv'],
  architect: [],
  qa: [],
};
const GIT_HELP = {
  'team-lead': 'The Lead only adds, commits, pushes its branch and, when resuming, merges the base.',
  engineer: 'The Engineer only adds, commits and restores: to undo changes, git restore [the files you changed].',
  architect: 'The Architect never changes git state.',
  qa: 'QA never changes git state.',
};
const GIT_GLOBAL_OK = new Set(['--no-pager', '-P', '--no-optional-locks', '--literal-pathspecs']);
const GH_ALLOWED = { 'team-lead': ['create', 'edit', 'ready', 'comment', 'view'], qa: ['view', 'comment'] };
const NPM_SCRIPTS = new Set(['test', 'lint', 'typecheck', 'coverage', 'build', 'verify']);
const TEAM_SCRIPT = /^(\.\/|\/.*\/)?\.claude\/team\/scripts\/(dor-check|plan-lint|ac-coverage|preflight|selftest)\.mjs$/;
const TEAM_SCRIPT_VAR = /^"?\$\{?CLAUDE_PROJECT_DIR\}?"?\/\.claude\/team\/scripts\/(dor-check|plan-lint|ac-coverage|preflight|selftest)\.mjs"?$/;
const teamScript = (w) => !!w && (w.dynamic ? TEAM_SCRIPT_VAR.test(w.raw) : TEAM_SCRIPT.test(w.text));
const QA_FORBIDDEN = new Set([
  'node', 'npx', 'tsx', 'ts-node', 'python', 'python3', 'deno', 'bun', 'psql', 'supabase', 'sqlite3', 'wget',
]);
const QA_NO_SCRIPTS = 'QA acts only through the browser: no scripts and no direct calls to the services';
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'eval']);
const FILE_CMDS = new Set(['rm', 'rmdir', 'unlink', 'mkdir', 'touch', 'cp', 'mv', 'tee']);
const SECRET = 'secrets stay out of reach: .env files other than *.example, and .claude/settings.local.json';
const QA_VAR = /^QA_USER/;

const FILE_READERS = new Set(['cat', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'diff', 'jq', 'grep', 'egrep', 'fgrep', 'rg', 'nl', 'column', 'sed', 'awk']);

const SECRET_NAMES = ['.env', '.env.local', '.env.production', '.env.development.local', '.envrc', 'settings.local.json'];

function globRe(pat) {
  return new RegExp(
    '^' + pat.replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\[!/g, '[^') + '$',
    'i',
  );
}

/** True when a file-name glob could match a secret, as the shell expands it (no dotfiles unless it starts with a dot). */
export function globMayMatchSecret(pat) {
  if (pat.includes('{')) return true;
  const re = globRe(pat);
  return SECRET_NAMES.some((name) => (pat.startsWith('.') || !name.startsWith('.')) && re.test(name));
}

/**
 * The names a glob matches: [] when its last part can't match a secret, the real matches when only its
 * last part is a pattern, and null when it can't tell.
 */
function expandGlob(ctx, text) {
  const k = text.lastIndexOf('/');
  const dir = k >= 0 ? text.slice(0, k) || '/' : '.';
  const pat = text.slice(k + 1);
  if (!/[*?[{]/.test(pat) || !globMayMatchSecret(pat)) return [];
  if (/[*?[{]/.test(dir) || pat.includes('{') || ctx.cwd === null) return null;
  const re = globRe(pat);
  try {
    return readdirSync(resolve(ctx.cwd, dir))
      .filter((name) => (pat.startsWith('.') || !name.startsWith('.')) && re.test(name))
      .map((name) => (k >= 0 ? `${dir}/${name}` : name));
  } catch {
    return [];
  }
}

// Commands whose operands are all file paths; grep and rg have a pattern first, skipped by textArgs.
const PATH_READERS = new Set(['cat', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'diff', 'nl', 'column', 'grep', 'egrep', 'fgrep', 'rg']);

/** True when a literal path is outside the repo; /dev/ files don't count. */
function outside(ctx, text) {
  if (text.startsWith('/dev/') || ctx.cwd === null) return false;
  if (!(isAbsolute(text) || text.startsWith('..'))) return false;
  return relPath(ctx.root, ctx.cwd, text) === null;
}

function runIdOf(ctx) {
  return ctx.run().id ?? null;
}

function checkTarget(role, ctx, w) {
  if (!w) return UNKNOWN;
  if (secretMention(w.text)) return deny(`${role} may not write ${w.text}: ${SECRET}`);
  if (w.dynamic) return UNKNOWN;
  let text = w.text;
  if (w.glob) {
    const k = text.search(/[*?[{]/);
    const prefix = text.slice(0, k);
    text = prefix.endsWith('/') || prefix === '' ? prefix || '.' : dirname(prefix);
  }
  const base = isAbsolute(text) ? '/' : ctx.cwd;
  if (base === null) return UNKNOWN;
  const rel = relPath(ctx.root, base, text);
  const why = w.glob ? (rel === null ? 'it is outside the repo' : null) : writeReason(role, rel, runIdOf(ctx));
  if (why) return deny(`${role} may not write ${w.text}: ${why}`);
  return w.glob ? UNKNOWN : ALLOW;
}

/** Indexes of words that are free text (commit messages, PR titles), skipped by the secret scan. */
function textArgs(argv) {
  const skip = new Set();
  const isCommit = argv[0] === 'git' && argv.includes('commit');
  const isGh = argv[0] === 'gh';
  argv.forEach((a, k) => {
    if (isCommit && (a === '-m' || a === '--message')) skip.add(k + 1);
    if (isCommit && (/^-m./.test(a) || a.startsWith('--message='))) skip.add(k);
    if (isGh && ['--title', '-t', '--body', '-b'].includes(a)) skip.add(k + 1);
    if (isGh && (a.startsWith('--title=') || a.startsWith('--body='))) skip.add(k);
  });
  if (['grep', 'egrep', 'fgrep', 'rg'].includes(argv[0])) {
    argv.forEach((a, k) => {
      if (/^--(exclude|exclude-dir|include)=/.test(a)) skip.add(k);
    });
    const e = argv.findIndex((a) => a === '-e' || a === '--regexp');
    if (e > 0) skip.add(e + 1);
    else {
      const p = argv.findIndex((a, k) => k > 0 && !a.startsWith('-'));
      if (p > 0) skip.add(p);
    }
  }
  return skip;
}

function envDump(argv) {
  const [a0, ...rest] = argv;
  if (a0 === 'printenv') return true;
  if (a0 === 'env') return rest.every((a) => a.startsWith('-') || /^[A-Za-z_]\w*=/.test(a));
  if (a0 === 'set') return rest.length === 0;
  if (a0 === 'export' || a0 === 'declare' || a0 === 'typeset') {
    return rest.length === 0 || (rest.some((a) => /^-[a-zA-Z]*[px]/.test(a)) && !rest.some((a) => a.includes('=')));
  }
  if (a0 === 'compgen') return rest.some((a) => /^-[a-zA-Z]*[ev]/.test(a));
  return false;
}

function gitParts(argv) {
  let i = 1;
  const globals = [];
  while (i < argv.length && argv[i].startsWith('-')) {
    const g = argv[i++];
    globals.push(g);
    if (['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env', '--exec-path'].includes(g)) i++;
  }
  return { globals, sub: argv[i], args: argv.slice(i + 1) };
}

function flagsOf(args, valueFlags = []) {
  const flags = [];
  const values = [];
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === '--') {
      values.push(...args.slice(k + 1));
      break;
    }
    if (a.startsWith('-') && a !== '-') {
      flags.push(a);
      if (valueFlags.includes(a)) k++;
    } else values.push(a);
  }
  return { flags, values };
}

/** True when a flag is `--name` or a prefix git would accept for it, such as --no-v for --no-verify. */
function longFlag(flag, name) {
  if (!flag.startsWith('--')) return false;
  const given = flag.slice(2).split('=')[0];
  return given.length > 0 && name.startsWith(given);
}

export function isForcePush(args) {
  const { flags, values } = flagsOf(args, ['-o', '--push-option', '--repo', '--receive-pack', '--exec']);
  return (
    flags.some((f) => ['force', 'force-with-lease', 'force-if-includes'].some((x) => longFlag(f, x)) || /^-[a-zA-Z]*f/.test(f)) ||
    values.some((v) => v.startsWith('+'))
  );
}

function gitRule(role, n, ctx) {
  const { globals, sub, args } = gitParts(n.argv);
  const reading = GIT_READ.has(sub) || (sub === 'branch' && args.every((a) => ['--show-current', '--list', '-a', '-r', '-v', '-vv'].includes(a))) || (sub === 'stash' && ['list', 'show'].includes(args[0]));
  const bad = globals.find((g) => !GIT_GLOBAL_OK.has(g) && !(reading && g === '-C'));
  if (bad) return deny(`git ${bad} is not allowed in runs: run git from the repo root without -C, -c or --git-dir`);
  if (!sub) return UNKNOWN;
  if (GIT_READ.has(sub)) return args.some((a) => a.startsWith('--output')) ? UNKNOWN : ALLOW;
  if (sub === 'branch' && args.every((a) => ['--show-current', '--list', '-a', '-r', '-v', '-vv'].includes(a))) return ALLOW;
  if (sub === 'stash' && ['list', 'show'].includes(args[0])) return ALLOW;
  if (sub === 'push' && role !== 'team-lead') return deny(`only the Lead pushes; ${role} never pushes`);
  const undo = role === 'engineer' && sub === 'checkout' && args.includes('--') && args.indexOf('--') <= 1;
  if (!GIT_WRITE[role].includes(sub) && !undo) return deny(`${role} may not run git ${sub}. ${GIT_HELP[role]}`);

  if (sub === 'push') {
    const run = ctx.run();
    if (run.error) return deny(`push only from the run's worktree: ${run.error}`);
    const ok =
      args.length === 2 &&
      args[0] === 'origin' &&
      (args[1] === `HEAD:agent/${run.id}` || args[1] === `HEAD:refs/heads/agent/${run.id}`);
    if (!ok) return deny(`push only with: git push origin HEAD:agent/${run.id} (no other branch, no --force)`);
    return ALLOW;
  }
  if (sub === 'merge') {
    if (args.length !== 2 || args[0] !== '--no-edit' || args[1].startsWith('-')) {
      return deny('the Lead merges only with git merge --no-edit [base], when resuming a run');
    }
    const run = ctx.run();
    const base = run.state?.base;
    if (base && args[1] !== base) return deny(`merge only the base branch (${base})`);
    return ALLOW;
  }
  if (sub === 'add') {
    const { flags, values } = flagsOf(args);
    if (flags.some((f) => longFlag(f, 'force') || /^-[a-zA-Z]*f/.test(f))) {
      return deny('git add --force could stage ignored files such as .env.local');
    }
    const runId = runIdOf(ctx);
    const whole = !values.length && flags.some((f) => /^-[a-zA-Z]*[Au]/.test(f) || longFlag(f, 'all') || longFlag(f, 'update'));
    if (role === 'team-lead') {
      const own = (v) => {
        const p = v.replace(/^\.\//, '').replace(/\/$/, '').toLowerCase();
        return p === '.claude/team/plan-checklist.md' || (runId && (p === `docs/specs/${runId}`.toLowerCase() || p.startsWith(`docs/specs/${runId}/`.toLowerCase())));
      };
      if (whole || !values.length || !values.every(own)) {
        return deny(`the Lead stages only the run documents: git add docs/specs/${runId ?? '[run-id]'} .claude/team/plan-checklist.md`);
      }
      return ALLOW;
    }
    if (whole) return deny('name the files you changed: git add -A or -u would also stage the run documents');
    const words = n.words.slice(n.words.length - args.length).filter((w) => values.includes(w.text));
    let allowed = words.length > 0;
    for (const w of words) {
      const v = checkTarget(role, ctx, w);
      if (v.deny) return deny(`${v.deny.replace(/ may not write /, ' may not stage ')}`);
      if (!v.allow) allowed = false;
    }
    return { allow: allowed };
  }
  if (sub === 'commit') {
    const { flags } = flagsOf(args, ['-m', '--message', '-F', '--file', '-C', '-c', '--author', '--date', '-t', '--template']);
    if (flags.some((f) => longFlag(f, 'amend'))) return deny('never amend a commit: make a new one');
    if (flags.some((f) => longFlag(f, 'no-verify') || /^-[a-zA-Z]*n/.test(f))) return deny('never skip the git hooks (--no-verify)');
    if (flags.some((f) => /^-[a-zA-Z]*a/.test(f) || longFlag(f, 'all'))) return deny('commit what you staged: git commit -a would also commit the run documents');
    return ALLOW;
  }
  // restore, rm and mv (Engineer): every path must be one the Engineer may write
  const words = n.words.slice(n.words.length - args.length);
  const paths = [];
  let options = true;
  for (let k = 0; k < words.length; k++) {
    const t = words[k].text;
    if (options && t === '--') options = false;
    else if (options && t.startsWith('-')) {
      if (t === '-s' || t === '--source') k++;
    } else if (!(undo && k === 0 && t !== '--')) paths.push(words[k]);
  }
  let allowed = paths.length > 0;
  for (const w of paths) {
    const v = checkTarget(role, ctx, w);
    if (v.deny) return v;
    if (!v.allow) allowed = false;
  }
  return { allow: allowed };
}

function ghRule(role, argv, ctx) {
  const allowed = GH_ALLOWED[role] || [];
  if (!allowed.length) return deny(`${role} never uses gh`);
  if (argv[1] !== 'pr' || !allowed.includes(argv[2])) return deny(`${role} may use only gh pr ${allowed.join(', ')}`);
  const state = ctx.run().state ?? {};
  const value = (...names) => {
    for (let k = 3; k < argv.length; k++) {
      for (const name of names) {
        if (argv[k] === name) return argv[k + 1];
        if (argv[k].startsWith(`${name}=`)) return argv[k].slice(name.length + 1);
      }
    }
    return undefined;
  };
  const bodyFile = value('--body-file', '-F');
  if (bodyFile !== undefined && bodyFile !== '-') {
    if (secretMention(bodyFile) || relPath(ctx.root, ctx.cwd ?? ctx.root, bodyFile) === null) {
      return deny('PR text comes only from files in the repo, such as .logs/pr-body.md');
    }
  }
  const base = value('--base', '-B');
  const head = value('--head', '-H');
  if (state.base && base !== undefined && base !== state.base) return deny(`the PR goes into the base branch, ${state.base}`);
  if (state.branch && head !== undefined && head !== state.branch) return deny(`the PR comes from the run branch, ${state.branch}`);
  if (argv[2] === 'create') {
    if (!argv.includes('--draft') && !argv.includes('-d')) return deny('open the PR as a draft: gh pr create --draft …');
    return ALLOW;
  }
  const target = argv[3] && !argv[3].startsWith('-') ? argv[3] : undefined;
  if (state.pr != null && target !== undefined && target.replace(/^#/, '') !== String(state.pr)) {
    return deny(`this run's PR is #${state.pr}`);
  }
  return ALLOW;
}

function npmRule(role, argv) {
  const sub = argv[1];
  // Only the Engineer passes arguments, such as a test path or --fix; for the others they could change code.
  const bare = (len) => role === 'engineer' || argv.length <= len;
  if (sub === 'ci' || sub === 'test' || sub === 't') return bare(2) ? ALLOW : UNKNOWN;
  if (sub === 'run' || sub === 'run-script') {
    const script = argv[2];
    if (NPM_SCRIPTS.has(script)) return bare(3) ? ALLOW : UNKNOWN;
    if (script === 'dev') {
      if (role !== 'qa') return deny('only QA runs the app (npm run dev)');
      const extra = argv.slice(3);
      const portOnly = extra.length === 0 || (extra[0] === '--' && ['--port', '-p'].includes(extra[1]) && /^\d+$/.test(extra[2] ?? '') && extra.length === 3);
      return portOnly ? ALLOW : deny('QA starts the app only with PORT=[port] nohup npm run dev, optionally with -- --port [port]');
    }
    if (script === 'start') return deny('the app runs only with npm run dev, and only QA runs it');
    return UNKNOWN;
  }
  if (sub === 'start') return deny('the app runs only with npm run dev, and only QA runs it');
  if (sub === 'publish') return deny('npm publish is never allowed');
  if (role === 'qa' && (sub === 'exec' || sub === 'x')) return deny(QA_NO_SCRIPTS);
  return UNKNOWN;
}

/** The Engineer may call the project's own tools through npx; nothing that would download a package. */
function npxRule(role, argv) {
  if (role === 'qa') return deny(QA_NO_SCRIPTS);
  if (role !== 'engineer') return UNKNOWN;
  return ['vitest', 'tsc', 'eslint', 'prettier'].includes(argv[1]) ? ALLOW : UNKNOWN;
}

const LOCAL_URL = /^(http:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?(\/[^\s@]*)?$/;

function curlRule(role, argv) {
  if (role !== 'qa') return UNKNOWN;
  const plain = new Set(['s', 'S', 'f', 'I']);
  const valued = new Set(['o', 'w', 'm']);
  const longPlain = ['--silent', '--show-error', '--fail', '--head'];
  const longValued = { '--output': 'o', '--write-out': 'w', '--max-time': 'm' };
  const refuse = deny(`${QA_NO_SCRIPTS}; curl only checks that the local app answers`);
  const urls = [];
  for (let k = 1; k < argv.length; k++) {
    const a = argv[k];
    const values = [];
    if (a.startsWith('--')) {
      if (longPlain.includes(a)) continue;
      if (!longValued[a]) return refuse;
      values.push([longValued[a], argv[++k]]);
    } else if (a.startsWith('-') && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        const c = a[j];
        if (plain.has(c)) continue;
        if (!valued.has(c)) return refuse;
        values.push([c, a.slice(j + 1) || argv[++k]]);
        break;
      }
    } else urls.push(a);
    for (const [flag, v] of values) {
      if (flag === 'o' && v !== '/dev/null') return deny('curl output goes only to /dev/null');
      if (flag === 'w' && String(v).startsWith('@')) return refuse;
    }
  }
  if (urls.some((u) => /^(http:\/\/)?[^/]+\/api(\/|$)/.test(u))) return deny(`${QA_NO_SCRIPTS}; the app's API is reached only through the UI`);
  if (urls.length && urls.every((u) => LOCAL_URL.test(u))) return ALLOW;
  return deny(`${QA_NO_SCRIPTS}; curl only reaches the local app at http://localhost:[port]`);
}

function killRule(n) {
  const rest = n.words.slice(1);
  let k = 0;
  if (rest[0]?.text === '-s' || rest[0]?.text === '-n') k = 2;
  else if (rest[0]?.text.startsWith('-')) k = 1;
  const pids = rest.slice(k);
  if (!pids.length && !n.xargs) return UNKNOWN;
  for (const p of pids) {
    if (p.dynamic && /^"?\$\(\s*lsof -ti tcp:\d+\s*\)"?$/.test(p.raw)) continue;
    if (p.dynamic || !/^\d+$/.test(p.text) || Number(p.text) < 2) return deny('kill only the PIDs of the app: kill $(lsof -ti tcp:[port])');
  }
  return ALLOW;
}

/** QA's browser: the local app only, credentials only in fill and type, screenshots only in .logs/. */
function playwrightRule(role, n, ctx) {
  if (role !== 'qa') return deny('only QA drives the browser');
  const [, sub] = n.argv;
  if (['eval', 'run-code'].includes(sub)) return deny('QA acts like a user: no eval or run-code');
  for (let k = 2; k < n.words.length; k++) {
    const w = n.words[k];
    const t = w.text;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t) && !LOCAL_URL.test(t)) return deny('QA tests only the local app at http://localhost:[port]');
    let file = null;
    if (t === '--filename' || t === '--output') file = n.words[k + 1];
    else if (/^--(filename|output)=/.test(t)) file = { ...w, text: t.replace(/^--[a-z]+=/, '') };
    else if (sub === 'state-save' && !t.startsWith('-')) file = w;
    if (file) {
      const v = checkTarget(role, ctx, file);
      if (v.deny) return v;
      if (!v.allow) return UNKNOWN;
    }
  }
  return ALLOW;
}

function fileRule(role, n, ctx) {
  const a0 = n.argv[0];
  if (a0 === 'rm') {
    const flags = n.argv.slice(1).filter((a) => a.startsWith('-') && a !== '--').join(' ');
    const r = /(^|\s)-[a-zA-Z]*[rR]|--recursive/.test(flags);
    const f = /(^|\s)-[a-zA-Z]*f|--force/.test(flags);
    if (r && f) return deny('rm -rf is blocked in this repo: use rm -r on what you created');
  }
  const ops = [];
  let options = true;
  for (let k = 1; k < n.words.length; k++) {
    const w = n.words[k];
    if (options && w.text === '--') {
      options = false;
      continue;
    }
    if (options && w.text.startsWith('-') && w.text !== '-') {
      if ((a0 === 'cp' || a0 === 'mv') && (w.text === '-t' || w.text.startsWith('--target-directory'))) return UNKNOWN;
      if (a0 === 'mkdir' && w.text === '-m') k++;
      continue;
    }
    ops.push(w);
  }
  let targets = ops;
  if (a0 === 'cp' || a0 === 'mv') {
    if (ops.length < 2) return UNKNOWN;
    const dest = ops[ops.length - 1];
    const srcs = ops.slice(0, -1);
    let destIsDir = srcs.length > 1 || dest.text.endsWith('/');
    if (!destIsDir && !dest.dynamic && !dest.glob && ctx.cwd !== null) {
      try {
        destIsDir = statSync(resolve(ctx.cwd, dest.text)).isDirectory();
      } catch {
        destIsDir = false;
      }
    }
    targets = destIsDir
      ? srcs.map((s) => (s.dynamic || s.glob ? { ...s } : { ...dest, text: join(dest.text, basename(s.text)) }))
      : [dest];
    if (a0 === 'mv') targets = targets.concat(srcs);
  }
  if (!targets.length) return UNKNOWN;
  let allowed = true;
  for (const t of targets) {
    const v = checkTarget(role, ctx, t);
    if (v.deny) return v;
    if (!v.allow) allowed = false;
  }
  return { allow: allowed };
}

function evalCmd(role, cmd, ctx) {
  let allowed = true;
  for (const r of cmd.redirects) {
    if (r.fd) continue;
    if (r.op === '<<') {
      if (r.heredoc.vars.some((v) => QA_VAR.test(v))) return deny(QA_CREDS);
      continue;
    }
    if (r.op === '<<<') {
      if ([...r.data.vars].some((v) => QA_VAR.test(v))) return deny(QA_CREDS);
      continue;
    }
    const t = r.target;
    if (['/dev/null', '/dev/stdout', '/dev/stderr', '/dev/tty'].includes(t.text) && !t.dynamic) continue;
    if (r.op === '<') {
      if (secretMention(t.text)) return deny(SECRET);
      if (!t.dynamic && outside(ctx, t.text)) return deny(`reads stay inside the repo: ${t.text} is outside it`);
      if (t.glob && (expandGlob(ctx, t.text) ?? ['?']).some((m) => m === '?' || secretMention(m))) return deny(SECRET);
      if (t.dynamic) allowed = false;
      continue;
    }
    const v = checkTarget(role, ctx, t);
    if (v.deny) return v;
    if (!v.allow) allowed = false;
  }

  const n = normalize(cmd);
  const typesCreds = role === 'qa' && n.argv[0] === 'playwright-cli' && ['fill', 'type'].includes(n.argv[1]);
  for (const w of cmd.words) if (!typesCreds && [...w.vars].some((v) => QA_VAR.test(v))) return deny(QA_CREDS);
  if (n.complex) return UNKNOWN;
  if (n.keywordOnly) return { allow: allowed };
  if (!n.argv.length) return { allow: allowed && !n.unsafeAssign };
  const { argv, words } = n;
  const a0 = argv[0];

  const skip = textArgs(argv);
  const textOnly = a0 === 'echo' || a0 === 'printf';
  for (let k = 0; k < words.length; k++) {
    if (textOnly || skip.has(k)) continue;
    const w = words[k];
    if (secretMention(w.text)) return deny(SECRET);
    if (/QA_USER/i.test(w.text) && !typesCreds) return deny(QA_CREDS);
    if (w.glob && !w.dynamic) {
      const matches = expandGlob(ctx, w.text);
      if (matches && matches.some((m) => secretMention(m))) return deny(`${SECRET}; ${w.text} matches one`);
      if (!matches && FILE_READERS.has(a0)) allowed = false;
    }
    if (w.dynamic && k > 0 && FILE_READERS.has(a0)) allowed = false;
    if (k > 0 && PATH_READERS.has(a0) && !w.dynamic && !w.text.startsWith('-') && outside(ctx, w.text)) {
      return deny(`reads stay inside the repo: ${w.text} is outside it`);
    }
  }
  if (envDump(argv)) return deny('printing the environment is not allowed: it holds the QA user credentials');
  if (['sudo', 'su', 'doas'].includes(a0)) return deny('sudo is never allowed');

  let r;
  if (a0 === 'cd' || a0 === 'pushd') {
    const t = words[1];
    if (!t) ctx.cwd = homedir();
    else if (t.dynamic || t.glob || t.text === '-') ctx.cwd = null;
    else if (isAbsolute(t.text)) ctx.cwd = resolve(t.text);
    else ctx.cwd = ctx.cwd === null ? null : resolve(ctx.cwd, t.text);
    r = ALLOW;
  } else if (a0 === 'set') {
    r = argv.slice(1).every((a) => /^[-+][euxo]+$/.test(a) || a === 'pipefail') ? ALLOW : UNKNOWN;
  } else if (a0 === 'popd') {
    ctx.cwd = null;
    r = ALLOW;
  } else if (SHELLS.has(a0)) {
    const k = a0 === 'eval' ? 1 : argv.indexOf('-c') + 1;
    if (k > 0 && argv[k] !== undefined) {
      const inner = checkBash(role, ctx.root, ctx.cwd ?? ctx.root, a0 === 'eval' ? argv.slice(1).join(' ') : argv[k], true);
      if (inner?.decision === 'deny') return deny(inner.reason.replace(/^guard: /, ''));
    }
    r = UNKNOWN;
  } else if (a0 === 'git') r = gitRule(role, n, ctx);
  else if (a0 === 'gh') r = ghRule(role, argv, ctx);
  else if (a0 === 'npm') r = npmRule(role, argv);
  else if (a0 === 'npx') r = npxRule(role, argv);
  else if (role === 'qa' && QA_FORBIDDEN.has(a0)) r = deny(QA_NO_SCRIPTS);
  else if (a0 === 'node') r = (role === 'team-lead' || role === 'architect') && teamScript(words[1]) ? ALLOW : UNKNOWN;
  else if (a0 === 'next' && ['dev', 'start'].includes(argv[1])) r = deny('only QA runs the app, with npm run dev');
  else if (a0 === 'curl') r = curlRule(role, argv);
  else if (a0 === 'playwright-cli') r = playwrightRule(role, n, ctx);
  else if (a0 === 'lsof') r = role === 'team-lead' || role === 'qa' ? ALLOW : UNKNOWN;
  else if (a0 === 'kill') r = role === 'team-lead' || role === 'qa' ? killRule(n) : UNKNOWN;
  else if (FILE_CMDS.has(a0)) r = fileRule(role, n, ctx);
  else if (READ_ONLY.has(a0)) r = readOnlyRule(n, ctx);
  else r = UNKNOWN;

  if (r.deny) return r;
  return { allow: allowed && r.allow && !n.unsafeAssign && !(n.xargs && a0 !== 'kill') };
}

const SED_PRINT = /^\s*((\d+|\$|\/[^/]*\/)(\s*,\s*(\d+|\$|\/[^/]*\/))?)?\s*p\s*$/;

function readOnlyRule(n, ctx) {
  const [a0, ...rest] = n.argv;
  if (a0 === 'find' && rest.some((a) => /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/.test(a))) return UNKNOWN;
  if (a0 === 'sort' && rest.some((a) => a === '-o' || a.startsWith('--output'))) return UNKNOWN;
  if (a0 === 'date' && rest.some((a) => a === '-s' || a.startsWith('--set'))) return UNKNOWN;
  if (a0 === 'uniq' && rest.filter((a) => !a.startsWith('-')).length > 1) return UNKNOWN;
  if (a0 === 'tree' && rest.some((a) => a === '-o' || a.startsWith('--output'))) return UNKNOWN;
  if (a0 === 'awk') {
    // reading only: no -f, no output redirection, pipes, system() or getline inside the program
    if (rest.some((a) => a === '-f' || a.startsWith('--file'))) return UNKNOWN;
    const program = rest.find((a, k) => !a.startsWith('-') && !['-F', '-v'].includes(rest[k - 1]));
    if (!program || /system|getline|ENVIRON|close|fflush|[>|]/.test(program)) return UNKNOWN;
    return ALLOW;
  }
  if (a0 === 'rg' && rest.some((a) => a.startsWith('--pre'))) return UNKNOWN;
  if (a0 === 'jq' && rest.some((a) => /\benv\b|\$ENV\b|\$__loc__/.test(a))) return deny(`jq may not read the environment: ${QA_CREDS}`);
  if (a0 === 'sed') {
    // only printing: sed -n with p scripts, which never write or run anything
    const scripts = [];
    let printOnly = rest.includes('-n');
    for (let k = 0; k < rest.length; k++) {
      const a = rest[k];
      if (a === '-e') scripts.push(rest[++k] ?? '');
      else if (a.startsWith('-')) printOnly &&= ['-n', '-E', '-r'].includes(a);
      else if (!scripts.length) scripts.push(a);
    }
    const ok = printOnly && scripts.length && scripts.every((sc) => sc.split(';').every((part) => SED_PRINT.test(part)));
    return ok ? ALLOW : UNKNOWN;
  }
  if (['grep', 'egrep', 'fgrep', 'rg'].includes(a0)) return recursiveSearch(n, ctx);
  return ALLOW;
}

/**
 * grep -r reads every file, ignored or not, so over a folder that holds .env files or .claude/ it would
 * print secrets. rg skips hidden and ignored files unless told otherwise.
 */
function recursiveSearch(n, ctx) {
  const [a0, ...rest] = n.argv;
  const recursive =
    a0 === 'rg'
      ? rest.some((a) => ['--hidden', '--no-ignore', '-u', '-uu', '-uuu', '-.'].includes(a))
      : rest.some((a) => a === '--recursive' || a === '-d' || a === '--directories=recurse' || /^-[a-zA-Z]*[rR]/.test(a));
  if (!recursive) return ALLOW;
  const includes = rest.filter((a) => a.startsWith('--include=')).map((a) => a.slice(10).replace(/^['"]|['"]$/g, ''));
  if (includes.length && includes.every((p) => !globMayMatchSecret(p))) return ALLOW;
  const skipsEnv = rest.some((a) => /^(--exclude=|-g=?!|--glob=!).*\.env/.test(a));
  const skipsClaude = rest.some((a) => /^(--exclude-dir=|-g=?!|--glob=!).*\.claude|^--exclude=.*settings\.local/.test(a));
  const operands = n.words.slice(1).filter((w) => !w.text.startsWith('-'));
  const explicitPattern = rest.includes('-e') || rest.includes('--regexp');
  const dirs = explicitPattern ? operands : operands.slice(1);
  if (dirs.some((w) => w.dynamic || w.glob) || ctx.cwd === null) return UNKNOWN;
  for (const d of dirs.length ? dirs.map((w) => w.text) : ['.']) {
    const abs = resolve(ctx.cwd, d);
    const rel = relative(abs, ctx.root);
    const holdsRoot = rel === '' || !(rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel));
    let names = [];
    try {
      names = readdirSync(abs);
    } catch {
      // not a folder
    }
    const env = holdsRoot || names.some((x) => secretMention(x));
    const claude = holdsRoot || names.includes('.claude');
    if ((env && !skipsEnv) || (claude && !skipsClaude)) {
      return deny(
        `${a0} over ${d} would also read .env files and .claude/settings.local.json. Add --exclude='.env*' --exclude-dir=.claude, or search a subfolder such as src/`,
      );
    }
  }
  return ALLOW;
}

const QA_CREDS = 'the QA user credentials ($QA_USER_*) are only typed into the browser by QA, never printed or passed on';

/** Decision for one Bash command from a team role. */
export function checkBash(role, root, cwd, command, nested = false) {
  if (command.includes('${!')) return { decision: 'deny', reason: 'guard: indirect expansion (${!…}) is not allowed in runs' };
  const parsed = parseShell(command);
  const ctx = { root, cwd, stack: [] };
  let cache;
  ctx.run = () => (cache ??= findRun(root));
  let allowed = parsed.complex.length === 0;
  for (const cmd of parsed.cmds) {
    if (cmd.scope === 'open') {
      ctx.stack.push(ctx.cwd);
      continue;
    }
    if (cmd.scope === 'close') {
      ctx.cwd = ctx.stack.length ? ctx.stack.pop() : ctx.cwd;
      continue;
    }
    const r = evalCmd(role, cmd, ctx);
    if (r.deny) return { decision: 'deny', reason: `guard: ${r.deny}` };
    if (!r.allow) allowed = false;
  }
  if (parsed.complex.length) {
    if (role !== 'team-lead' && /\bgit\b[^\n;&|]*\bpush\b/.test(command)) {
      return { decision: 'deny', reason: `guard: only the Lead pushes; ${role} never pushes` };
    }
    if (role !== 'qa' && /\$\{?QA_USER_/.test(command)) return { decision: 'deny', reason: `guard: ${QA_CREDS}` };
  }
  if (nested) return null;
  return allowed ? { decision: 'allow', reason: `guard: allowed for ${role}` } : null;
}

// ---------------------------------------------------------------------------------------------
// Other tools

function checkWrite(role, root, cwd, path) {
  if (!path) return null;
  const rel = relPath(root, cwd, path);
  const why = writeReason(role, rel, findRun(root).id ?? null);
  return why ? { decision: 'deny', reason: `guard: ${role} may not write ${rel ?? path}: ${why}` } : null;
}

function checkRead(role, path) {
  if (path && secretMention(path)) return { decision: 'deny', reason: `guard: ${SECRET}` };
  return null;
}

function checkLaunch(role, root, input) {
  if (role !== 'team-lead') return { decision: 'deny', reason: `guard: ${role} does not launch agents` };
  for (const key of ['model', 'isolation']) {
    if (input[key] !== undefined && input[key] !== null && input[key] !== '') {
      return { decision: 'deny', reason: `guard: never pass ${key} when launching a team agent; its definition fixes it. Launch again without it.` };
    }
  }
  if (input.run_in_background === true) {
    return { decision: 'deny', reason: 'guard: launch team agents in the foreground, one at a time; launch again without run_in_background.' };
  }
  if (!/^(1|true)$/i.test(process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS ?? '')) {
    return {
      decision: 'deny',
      reason:
        'guard: the Lead was started without CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1, so agents would run in the background. Juan restarts it with the command in the team README.',
    };
  }
  const run = findRun(root);
  if (run.error) return { decision: 'deny', reason: `guard: team agents are launched only from a run's worktree: ${run.error}` };
  if (['READY', 'BLOCKED'].includes(run.state.status)) {
    return { decision: 'deny', reason: `guard: the run is ${run.state.status}; no more launches until it is resumed` };
  }
  const limit = Number.isInteger(run.state.limits?.agent_launches) ? run.state.limits.agent_launches : DEFAULT_LAUNCH_LIMIT;
  const file = join(root, LAUNCH_LOG);
  const used = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0;
  if (used >= limit) {
    return {
      decision: 'deny',
      reason: `guard: limit_exceeded: ${used} of ${limit} agent launches used in this run. Only Juan raises limits.agent_launches.`,
    };
  }
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${new Date().toISOString()} ${input.subagent_type ?? '?'} ${run.id}\n`);
  return { decision: 'allow', reason: `guard: launch ${used + 1} of ${limit}`, silent: true };
}

/** Outside the team: ask before every git push, deny a force push (the old git-push-guard.sh, adjusted). */
export function checkHumanPush(command) {
  const parsed = parseShell(command);
  let push = false;
  for (const cmd of parsed.cmds) {
    if (cmd.scope) continue;
    const n = normalize(cmd);
    if (n.argv[0] !== 'git') continue;
    const { sub, args } = gitParts(n.argv);
    if (sub !== 'push') continue;
    if (isForcePush(args)) {
      return { decision: 'deny', reason: 'guard: force-push is blocked in this repo. If you really mean it, run it yourself in a terminal.' };
    }
    push = true;
  }
  if (!push && /\bgit\b[^\n;&|]*\bpush\b/.test(command)) push = true;
  return push ? { decision: 'ask', reason: 'guard: git push needs your explicit approval.' } : null;
}

// ---------------------------------------------------------------------------------------------
// Entry point

export function decide(input) {
  const role = ROLES.includes(input.agent_type) ? input.agent_type : null;
  const tool = input.tool_name;
  const ti = input.tool_input ?? {};
  const cwd = input.cwd || process.cwd();
  try {
    if (!role) return tool === 'Bash' ? checkHumanPush(String(ti.command ?? '')) : null;
    const root = findRoot(cwd);
    switch (tool) {
      case 'Write':
      case 'Edit':
      case 'MultiEdit':
        return checkWrite(role, root, cwd, ti.file_path);
      case 'NotebookEdit':
        return checkWrite(role, root, cwd, ti.notebook_path);
      case 'Read':
        return checkRead(role, ti.file_path);
      case 'Grep':
        return checkRead(role, ti.path);
      case 'Agent':
      case 'Task':
        return checkLaunch(role, root, ti);
      case 'Bash':
        return checkBash(role, root, cwd, String(ti.command ?? ''));
      default:
        return null;
    }
  } catch (err) {
    if (!role) return null;
    return { decision: 'deny', reason: `guard: internal error, so the call is blocked: ${err.message}` };
  }
}

function logDecision(input, result) {
  const role = input.agent_type;
  if (!ROLES.includes(role)) return;
  const tool = input.tool_name;
  if (!(tool === 'Bash' || tool === 'Agent' || tool === 'Task' || result?.decision === 'deny')) return;
  try {
    const root = findRoot(input.cwd || process.cwd());
    const file = join(root, GUARD_LOG);
    mkdirSync(dirname(file), { recursive: true });
    const ti = input.tool_input ?? {};
    const detail = String(ti.command ?? ti.file_path ?? ti.subagent_type ?? '').replace(/\s+/g, ' ').slice(0, 200);
    const decision = result?.decision ?? 'no-decision';
    const reason = result && result.decision !== 'allow' ? ` reason="${result.reason.replace(/"/g, "'")}"` : '';
    appendFileSync(file, `${new Date().toISOString()} ${role} ${tool} ${decision}${reason} | ${detail}\n`);
  } catch {
    // logging never blocks
  }
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return;
  }
  const result = decide(input);
  logDecision(input, result);
  if (!result || result.silent) return;
  const out = { hookEventName: 'PreToolUse', permissionDecision: result.decision, permissionDecisionReason: result.reason };
  process.stdout.write(JSON.stringify({ hookSpecificOutput: out }) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
