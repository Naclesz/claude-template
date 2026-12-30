# Claude Code Project Template

A pre-configured starter template for [Claude Code](https://claude.com/claude-code). Clone or copy this repository when starting a new project to begin with a curated set of Claude conventions, guardrails, agents, an agent team that takes an approved PRD to a tested PR, and a full Spec-Driven Development (SDD) workflow already in place — instead of setting everything up from scratch each time.

## Purpose

Every new project usually needs the same baseline: sensible working rules for the AI, permission guardrails, a code review process, and a repeatable way to go from idea to shipped feature. This template bundles all of that so you can drop it into a fresh repo and start building immediately.

## What's Inside

```
.
├── CLAUDE.md                 # Global working rules for Claude in this repo
├── .claude/
│   ├── settings.json         # Permissions + hooks (shared, versioned)
│   ├── settings.local.json   # Personal, local overrides (not shared; QA credentials go here)
│   ├── hooks/                # Hook scripts
│   │   ├── guard.mjs         # One PreToolUse hook: push rules, secrets, agent-team roles
│   │   ├── guard.selftest.mjs # Its self-test
│   │   └── eslint-fix.sh     # Auto-lints written JS/TS files
│   ├── agents/
│   │   ├── code-reviewer.md  # Senior code reviewer subagent
│   │   ├── team-lead.md      # Agent team: runs the flow (`claude --agent team-lead`)
│   │   ├── architect.md      # Agent team: plans and reviews
│   │   ├── engineer.md       # Agent team: implements one task per commit
│   │   └── qa.md             # Agent team: tests the PR in the browser
│   ├── team/                 # Agent team protocol, templates and scripts
│   │   ├── TEAM.md
│   │   ├── definition-of-ready.md
│   │   ├── plan-checklist.md
│   │   ├── templates/        # prd, plan, review, qa-report, progress, retro, state
│   │   └── scripts/          # dor-check, plan-lint, ac-coverage, preflight, selftest
│   ├── skills/
│   │   ├── frontend-design/  # Distinctive frontend design skill
│   │   │   └── SKILL.md
│   │   └── product-designer/ # Product design (UX/UI, design systems, research)
│   │       ├── SKILL.md
│   │       └── scripts/      # Journey mapper, usability scorer, design critique
│   │   ├── rfc-writer/       # Concise executive RFCs (in Spanish) for architecture review
│   │   │   ├── SKILL.md
│   │   │   └── assets/       # rfc-template.md
│   │   └── adr-writer/       # Concise ADRs recording an agreed decision
│   │       ├── SKILL.md
│   │       └── assets/       # adr-template.md
│   └── commands/             # Slash commands (SDD workflow, /team-reflect)
│       ├── sdd.specify.md
│       ├── sdd.clarify.md
│       ├── sdd.plan.md
│       ├── sdd.tasks.md
│       ├── sdd.implement.md
│       ├── sdd.status.md
│       └── team-reflect.md   # Agent team retrospective
├── .sdd/
│   └── templates/            # Document templates used by SDD commands
│       ├── spec-template.md
│       ├── plan-template.md
│       └── tasks-template.md
└── DOCS/
    ├── SDD.md                # Full Spec-Driven Development guide
    └── REPO-CONTRACT.md      # What a repo needs before the agent team runs on it
```

## Tools & Configuration

### 1. `CLAUDE.md` — Working Rules

Project-level instructions that shape how Claude behaves in every session. The four core principles are:

1. **Think Before Coding** — surface assumptions, tradeoffs, and confusion instead of guessing.
2. **Simplicity First** — write the minimum code that solves the problem; nothing speculative.
3. **Surgical Changes** — touch only what the task requires; don't refactor unrelated code.
4. **Goal-Driven Execution** — turn tasks into verifiable success criteria and loop until met.

### 2. Permissions — `.claude/settings.json`

Guardrails that control which shell commands Claude may run without asking.

- **Allowed:** common safe commands (`npm test`, `npm run lint`, `npm run dev`, `npm run build`, `npm run format`, `git status`, `git diff`, `git log`).
- **Denied:** destructive or risky commands (`rm -rf`, `git reset --hard`, `git clean`, `git push --force` or `-f`, `npm publish`, `sudo`), and reading `.env*` files other than `.env*.example`, and `.claude/settings.local.json`.

### 3. Hooks — `.claude/settings.json` + `.claude/hooks/`

Automated actions triggered by tool events. Hooks are registered in `settings.json` and their logic lives in scripts under `.claude/hooks/`.

- **`PreToolUse` on Bash, Write, Edit, MultiEdit, NotebookEdit, Read, Grep and Agent (`guard.mjs`):** in your own sessions it only watches `git push`: it requires **explicit approval** before every push and denies force pushes. For the agent team's roles it also enforces what each role may write and run, keeps them away from `.env*` files and `.claude/settings.local.json`, and lets only the Lead push, only to `agent/*`. It logs the team's decisions to `.logs/guard.log`. After changing it, run `node .claude/hooks/guard.selftest.mjs`.
- **`PostToolUse` on `Write` (`eslint-fix.sh`):** runs `npx eslint --fix` on any written `.js`, `.jsx`, `.ts`, or `.tsx` file so newly created code is auto-linted.

> ### ⚠️ IMPORTANT
>
> **Both hooks (`PreToolUse` and `PostToolUse`) are designed for the agent team and are quite restrictive** about what agents can write, read and run outside the context assigned to them (and `guard.mjs` also requires approval on every `git push`).
>
> **If you are NOT going to use this template with the agent team, disable both hooks.** Otherwise they will limit the work of other agents and workflows. `settings.json` is plain JSON and does not allow comments, so do one of the following:
>
> - Add `"disableAllHooks": true` at the top level of `.claude/settings.json` (quickest; easy to revert), or
> - Cut the whole `"hooks"` block out of `.claude/settings.json` (keep the scripts in `.claude/hooks/` in case you need them later).
>
> Do this right after copying the template (see Getting Started, step 3).

### 4. Agents — `.claude/agents/code-reviewer.md`

A `code-reviewer` subagent acting as a Staff Engineer. It reviews changes across five dimensions — **correctness, readability, architecture, security, and performance** — and returns categorized findings (Critical / Important / Suggestion) with a clear APPROVE or REQUEST CHANGES verdict. Use it for a thorough review before merging.

The agent team's four agents (`team-lead`, `architect`, `engineer` and `qa`) are described in section 7. They only work inside a team run.

### 5. Skills — `.claude/skills/`

Reusable, self-contained capabilities Claude can invoke on demand.

- **`frontend-design`:** guides Claude to produce distinctive, non-templated frontend designs — making deliberate, opinionated choices about palette, typography, layout, motion, and copy, with a brainstorm → critique → build → critique-again process to avoid generic AI aesthetics.
- **`product-designer`:** acts as a senior product designer covering UX research, journey mapping, information architecture, design systems/tokens, prototyping, and usability testing — driven by a Discover → Define → Develop → Test → Deliver workflow. Ships with Python scripts for journey mapping, usability (SUS) scoring, and heuristic design critique.
- **`rfc-writer`:** writes concise, executive RFCs readable in 5 minutes to share with architecture colleagues *before* implementation. Fixed sections: Problema a resolver, Estado actual, Propuesta de solución, Soluciones descartadas, Preguntas abiertas. Uses `assets/rfc-template.md`.
- **`adr-writer`:** writes concise Architecture Decision Records for a decision that is *already agreed* (typically after an RFC). Fixed sections: Context, Decision, Consequences, Alternatives considered, Notes. Uses `assets/adr-template.md`.

Typical flow: `rfc-writer` to propose → agree with the team → `adr-writer` to record the decision.

### 6. Spec-Driven Development (SDD)

A structured methodology for building features with a clear trail from idea to code:

```
Idea → Spec → Plan → Tasks → Implement
```

It's implemented as six slash commands (`.claude/commands/`), backed by document templates (`.sdd/templates/`), and documented in full in [`DOCS/SDD.md`](DOCS/SDD.md).

| Command | Purpose | Depends on |
|---------|---------|------------|
| `/sdd.specify <desc>` | Create a feature spec + branch from a natural-language description | — |
| `/sdd.clarify` | Ask up to 5 targeted questions to resolve ambiguities in the spec | spec.md |
| `/sdd.plan` | Generate technical plan, research, data model, contracts, quickstart | spec.md |
| `/sdd.tasks` | Break the plan into a phased, dependency-ordered task list | plan.md, spec.md |
| `/sdd.implement [phase]` | Execute tasks phase by phase, tracking progress | tasks.md |
| `/sdd.status` | Show current branch, documents, and task progress | — |

**Typical workflow:**

```
/sdd.specify "a user dashboard with recent activity"
/sdd.clarify        # optional
/sdd.plan
/sdd.tasks
/sdd.implement 1    # run phase by phase
```

### 7. Agent team — `.claude/agents/` + `.claude/team/`

Four agents that take one approved PRD to a tested PR that is ready to merge: the **Lead** runs the flow, the **Architect** writes the plan and reviews the work, the **Engineer** implements each task with its tests, and **QA** tests the PR through the browser against the real services. The protocol is [`.claude/team/TEAM.md`](.claude/team/TEAM.md).

Before the first run, the repo must meet [`DOCS/REPO-CONTRACT.md`](DOCS/REPO-CONTRACT.md): fill in the agent-team sections of `CLAUDE.md` (Commands to Project map), install Playwright CLI (`npm install -g @playwright/cli@latest`), have `gh` 2.99 or later, and put the QA user's `QA_USER_EMAIL` and `QA_USER_PASSWORD` in the `env` block of `.claude/settings.local.json`. `node .claude/team/scripts/preflight.mjs` checks the mechanical part.

To start a run, write the PRD from `.claude/team/templates/prd.md` as `docs/specs/<date>-<slug>/prd.md`, set it to `approved`, commit it and start the Lead:

```bash
CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1 claude --agent team-lead --permission-mode acceptEdits "run docs/specs/<run-id>/"
```

After a run, `/team-reflect docs/specs/<run-id>` proposes 1–3 changes to the team, with evidence, and changes nothing until you approve.

## Getting Started

1. **Copy the template into your new project:**

   ```bash
   cp -r claude-template/. my-new-project/
   cd my-new-project
   ```

   (Or use this repository as a GitHub template.)

2. **Adjust `settings.json`** to match your project's package scripts and tooling.

3. **⚠️ Important — decide on the hooks.** The `PreToolUse` and `PostToolUse` hooks in `settings.json` are built for the agent team and are very restrictive for any other agent or workflow. If you won't use the agent team, **disable both** (see section 3, Hooks).

4. **Optionally add a constitution.** `DOCS/SDD.md` references a `.sdd/constitution.md` file that holds your project standards and quality gates (checked during `/sdd.plan`). It isn't included in this template — create it when you're ready to enforce project-specific rules.

5. **For the agent team,** fill in the `[placeholders]` in the `CLAUDE.md` sections from Commands to Project map, and see section 7.

6. **Start building** with the SDD workflow or just start coding — Claude will follow the rules in `CLAUDE.md` either way.

## Further Reading

- [`DOCS/SDD.md`](DOCS/SDD.md) — Complete Spec-Driven Development guide with command references, document formats, workflows, and best practices.
- [`DOCS/REPO-CONTRACT.md`](DOCS/REPO-CONTRACT.md) — What a repo needs before the agent team runs on it, and how to install the team.
- [`.claude/team/TEAM.md`](.claude/team/TEAM.md) — The agent team's protocol: states, artifacts, gates and limits.
