# Repo contract

> Phase 1 · Approved by Juan on 2026-10-08, including Claude's proposals. Amended the same day after reviewing Recipe assistant: env example names and three more `.gitignore` entries.
> Installed in claude-template on 2026-10-22 (P17). From then on, this file is the source of truth.

What a repo needs so the agent team can take an approved PRD to a tested PR on its own. Phase 1 keeps the minimum for the first runs; what comes later is listed at the end.

Three ideas behind every item:

1. **A command decides, not an agent.** Every check the team relies on is a command with an exit code.
2. **Deterministic tests, real QA.** Tests never touch real services. QA checks the new flow against the real ones, with its own user.
3. **Short output.** Commands are quiet when they pass and precise when they fail. Logs are what fill the context in fix loops.

Part 1 is the section of `CLAUDE.md` that runs from `## Commands` to `## Project map`. This template ships it with `[placeholders]`; in a repo that didn't start from the template, copy it from this template's `CLAUDE.md` and fill it in. Part 2, below, is the checklist for preparing a repo, and it lives only here (D3). `preflight` checks its mechanical items before every run and says how to fix each failure.

## Part 2 — Checklist

**Must**: phase 1 doesn't work without it. **Should**: worth having soon. Anything else is under Later.

### Commands and gate

- [ ] **Must** · The Part 1 commands exist and behave as described. A `setup` script is only needed if the repo needs more than `npm ci`.
- [ ] **Must** · `verify` runs every step even if one fails, so a single fix round sees every failure.
- [ ] **Must** · `main` is green: `verify` passes on `main` before a run starts. If it doesn't, the run stops at intake. Fixing earlier failures is not the run's job.
- [ ] **Should** · Speed: `test` takes under a minute and `verify` a few minutes. Claude Code's Bash tool stops a command after 2 minutes by default, so longer steps need an explicit timeout or a background run.

### Environment

- [ ] **Must** · Pinned Node version (`.nvmrc` or `engines`) and a committed lockfile.
- [ ] **Must** · An env example file (`.env.example`, or another `.env*.example` name) lists every variable, with comments.
- [ ] **Must** · `.worktreeinclude` lists `.env.local`, so the app runs in agent worktrees against the real services (D1).
- [ ] **Must** · Agents never read `.env*` files other than the `.env*.example` ones, and never print env values. A hook blocks the reading. With real keys in the worktree, this is no longer optional.
- [ ] **Must** · `PORT` is configurable, so QA knows the URL and its server doesn't clash with yours.
- [ ] **Must** · `.gitignore` covers `.claude/worktrees/`, `.claude/settings.local.json` (QA credentials go there), env files, `coverage/`, `.logs/`, `*.tsbuildinfo`, `docs/specs/*/state.json`, `.playwright-cli/` (QA's browser snapshots) and, in Next apps, `next-env.d.ts` (Next rewrites it when `dev` starts).

### Tests (D2)

- [ ] **Must** · A unit and integration test runner with coverage thresholds in its config: 80% for lines, statements and functions, and 75% for branches. They cover all the app code, pages and components included. Vitest suits Next + TS.
- [ ] **Must** · Every external service is mocked in tests, and a request that isn't mocked fails the test. Tests never load `.env.local`.
- [ ] **Must** · AC IDs in test titles (Part 1). The Architect's review and QA can then match ACs to tests with a search.
- [ ] **Must** · No flaky tests, and agents never lower thresholds or skip tests to make a check pass (Part 1).
- [ ] **Should** · Integration tests cover API routes and components with their services mocked. They catch much of what E2E tests would, without a browser.
- [ ] **Should** · Tests use a fixed time zone, and fake timers for time logic.

### QA in the real environment (D1)

- [ ] **Must** · A QA user in the real environment, created by Juan and used only by QA.
- [ ] **Must** · Its credentials reach the QA agent outside the repo and outside `.env*` files, for example as `QA_USER_EMAIL` and `QA_USER_PASSWORD` in the `env` block of `.claude/settings.local.json`.
- [ ] **Must** · Only QA starts the app, and it acts only through the UI with that user: no scripts, admin keys or direct calls to the services.
- [ ] **Must** · The Architect's review calls out any change that deletes or overwrites stored data or uses admin keys. QA doesn't exercise those paths against real data and lists them in the PR for Juan.
- [ ] **Must** · Playwright CLI and its browser are installed on the machine: `npm install -g @playwright/cli@latest`. `preflight` checks that it opens.
- [ ] **Should** · Accessible UI: labelled inputs, named buttons and links. QA reads pages through their accessibility snapshot, and tests find elements by role.

### Context for agents (D3)

- [ ] **Must** · CLAUDE.md with the Part 1 sections, under 200 lines.
- [ ] **Must** · Run folders at `docs/specs/<date>-<slug>/`. The approved PRD is `prd.md` inside it, committed on the base branch, and the team writes its artifacts beside it (see TEAM.md).

### Git and GitHub

- [ ] **Must** · `origin` on GitHub, and `gh` installed, authenticated and recent enough to attach images to PR comments (2.99 or later).
- [ ] **Must** · Agents never push to `main` or force-push. A local hook enforces it. Add GitHub branch protection if your plan has it (private repos need GitHub Pro).
- [ ] **Must** · Agent branches are named `agent/<run-id>`, where the run id is the run folder name (`<date>-<slug>`), so the hook can allow pushes only there.
- [ ] **Should** · Conventional Commits with the task ID, for example `feat(T3): …`.
- [ ] **Should** · If the host builds a preview per PR (Vercel does), check that previews don't use production keys or data. Every agent PR will trigger one. On Vercel, the simplest fix is to skip agent branches with `"git": {"deploymentEnabled": {"agent/*": false}}` in `vercel.json`: QA tests locally and `verify` already runs the build. Keep Vercel Authentication on for the other previews.

### Installed by the agent team (claude-template, not the app)

Installed in claude-template in P17. To add the team to an app repo, copy these files and run the checks at the end.

- `.claude/agents/`: `team-lead`, `architect`, `engineer` and `qa`.
- `.claude/team/`: `TEAM.md` (the protocol), `definition-of-ready.md`, `plan-checklist.md` (the Lead's calibration list), `templates/` (the PRD template is `prd.md`) and `scripts/` (`dor-check`, `plan-lint`, `ac-coverage` and `preflight`, with `lib.mjs` and `selftest.mjs`).
- `.claude/hooks/guard.mjs`: the `PreToolUse` hook. For each team role it allows the commands and writes its definition needs, denies the rest and keeps it from reading `.env*` files other than the `.env*.example` ones, and `.claude/settings.local.json`. Only the Lead pushes, and only to `agent/*`. Outside the team it asks before every `git push`. Force pushes are always denied. `guard.selftest.mjs` is its self-test.
- `.claude/settings.json`: registers the hook, the allowed and denied commands (the `deny` rules also keep your own sessions from reading those secrets) and `worktree.baseRef: "head"`.
- `.claude/commands/team-reflect.md`: `/team-reflect`, the retrospective you run after a run.
- `.gitignore`: the agent-team entries above (`.claude/worktrees/`, `.claude/settings.local.json`, `.logs/`, `.playwright-cli/` and `docs/specs/*/state.json`).
- Checks after installing: `node .claude/hooks/guard.selftest.mjs`, `node .claude/team/scripts/selftest.mjs` and, in the app, `node .claude/team/scripts/preflight.mjs`.

### Later (not phase 1)

- E2E tests with Playwright Test for the critical flows.
- Isolated data for QA: a local database with seeds (needs Docker), or a test project and store. With it, a `db:reset` command.
- CI that runs `verify` on each PR (D4).
- Parallel runs: one port and one data set per worktree.
- Cloud: secrets in the cloud environment.
- Coverage of changed lines and visual regression.
- `AGENTS.md` if you use other tools. CLAUDE.md can import it with `@AGENTS.md`.

## Decisions (2026-10-08)

- **D1** · No local database, seeds or Docker. Unit and integration tests mock every external service. QA tests the PR locally, from the worktree, against the real services, with its own user. Juan accepts the risk; the guards are under "QA in the real environment".
- **D2** · Coverage threshold: 80%, reached before the first run. Branches at 75%.
- **D3** · Part 1 in each repo's CLAUDE.md. Part 2 only in claude-template (`DOCS/REPO-CONTRACT.md`); app repos don't carry it.
- **D4** · CI comes later.
- No E2E tests in phase 1.
