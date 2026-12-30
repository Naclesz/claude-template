# Agent team protocol

> Version 1.2 · Approved by Juan on 2026-10-09. Version 1.1, 2026-10-13: aligned with the approved agents (P12) and templates (P13). Version 1.2, 2026-10-15: aligned with the hooks (P14). Version 1.3, 2026-10-20: the Architect reads the calibration list when it plans (P16).
> Built from the decisions in the analysis (`Agent team de desarrollo — análisis y decisiones.md`) and the flow in `Flujo del equipo.md`.

How a run works: roles, files, states, gates, limits and what each agent returns. The flow diagram is the picture of this file, so a change to one means a change to the other.

**Readers.** Juan, and the Lead at the start of every run. Subagents don't read this file: their definitions carry the rules each one needs, written from here (the rules become part of the agent's system prompt and cost no extra reads).

## 1. What a run is

- One run takes one approved PRD to one branch and one PR.
- One Engineer, tasks one after another. The plan still marks parallel tasks with `[P]`; v1 ignores the mark.
- One active run per repo.
- Juan acts at two planned points: launching (approving the PRD) and merging. While `plan_approval` is `human` he also approves the plan. Anything else is an exception: a limit was hit or there is a technical blocker.
- Agents and this file don't change themselves. The retro proposes 1–3 changes and Juan applies them.
- Later versions add parallel Engineers and agents that talk to each other. They will use this same protocol: files with one owner, stable IDs, `[P]` marks and a single writer of state.

## 2. Roles

| Role | Model | Does | May write | Never |
|---|---|---|---|---|
| Lead | Sonnet | Main session. Follows the runbook: routes results, owns state, runs scripts, pushes, opens the PR, writes the retro | `state.json`, `progress.md`, `retro.md`; the PR (push, create, edit, ready); commits of run documents; the calibration list | Code, tests, plan, review, QA report |
| Architect | Opus | Writes the plan, settles tasks the plan can't resolve, reviews the finished work | `plan.md`, `review.md` | Code, tests, state |
| Engineer | Sonnet | One task or fix task per launch: code, tests, one commit | Code and tests; local commits on the run branch | Specs (`prd.md`, `plan.md`, `review.md`, `qa-report.md`), state, push, running the app |
| QA | Sonnet | Runs the PR locally against the real services and tests its ACs and UX from the outside with Playwright CLI, as the QA user | `qa-report.md`, screenshots, the PR comment | Code, tests, plan, PRD; scripts or direct calls to the services |
| Juan | none | Approves the PRD (that is the launch), approves plans while `plan_approval` is `human`, merges | `prd.md` | n/a |

- Each agent has one fixed model in its definition. The Lead never overrides it when launching.
- Write limits and allowed commands are enforced by one `PreToolUse` hook, `.claude/hooks/guard.mjs`, that reads `agent_type` (R4). CLAUDE.md is context, not enforcement. A step the hook denies with a reason that names another way is done that way once; otherwise it is `BLOCKED_TECH`.
- No agent pushes to `main`, merges, force-pushes, reads or writes `.env*` files other than the `.env*.example` ones, or deletes outside the repo. Nobody uses `--dangerously-skip-permissions`.
- Agents don't message each other. They communicate through files, and the Lead passes paths, not content.

## 3. Run folder and git

**Launch.** Juan writes the PRD in a run folder, `docs/specs/<date>-<slug>/prd.md` (for example `docs/specs/2026-10-08-log-chat-questions/`), with `status: approved`. He commits it on the base branch and starts the Lead on that folder. The folder name is the **run id**. Launch option: `plan_approval` set to `human` or `lead` (default `human`).

| File | Owner | What it is | In git |
|---|---|---|---|
| `prd.md` | Juan | Product requirements and ACs. Doesn't change during the run | yes |
| `plan.md` | Architect | Tasks, dependencies, `[P]`, files, verification, and the decisions and contracts the tasks need. Ends with the section "Clarifications and plan changes" | yes |
| `review.md` | Architect | Verdict and findings of the review | yes |
| `qa-report.md` | QA | Verdict, result per AC and findings | yes |
| `progress.md` | Lead | Event log, one line per event | yes |
| `retro.md` | Lead | Outcome, rounds and tokens used, what worked, what didn't, 1–3 proposed changes | yes |
| `state.json` | Lead | Machine state; the only thing needed to resume a run | no, gitignored |

**`state.json` and `progress.md`.** One says where the run is now; the other, how it got there.

| | `state.json` | `progress.md` |
|---|---|---|
| What it is | The current snapshot: state, tasks, rounds, last failure, block | The history: one line per event |
| How it's written | Overwritten at every transition | Only appended to |
| Who reads it | The Lead at every step, and the scripts and hooks (rounds, plan hash) | The retro (tokens, rounds, times) and Juan |
| Format | JSON, for machines | Text, for people |
| In git | No | Yes, it goes in the PR |

Why two files: the Lead reads the state at every step, so it must stay small. With the history inside, every step would cost more tokens as the run advances; rebuilding the state from the log would make the Lead reinterpret the whole log at every step. And since the Lead remembers nothing between sessions, `state.json` is what makes resuming possible.

**Git.**

- The Lead creates a worktree and the branch `agent/<run-id>` from the base branch.
- The Engineer makes one commit per task on that branch: `type(T3): summary`, or `type(F1): summary` for a fix task.
- The Lead commits the run documents at the end of each phase and when a run ends `BLOCKED`, so the branch always holds the work.
- Only the Lead pushes, and only `agent/*` branches.
- The PR opens as a draft in phase 6 and is marked ready in phase 8.
- Screenshots go in the PR comment and are not committed. Script logs go to `.logs/` (ignored); the Lead reads excerpts only.

**PR description.** The Lead writes it in phase 6 and updates it after QA:

- link to the PRD;
- table of ACs and the tests that cover them;
- **Decisions taken without a human**: every clarification and plan change, one line each;
- **Not exercised against real data**: the changes the review called out as deleting or overwriting stored data, which QA skips;
- non-blocking review notes and QA concerns;
- how to test;
- rounds used per gate.

## 4. States

| State | Phase | Who acts | What happens | Exits to |
|---|---|---|---|---|
| `INTAKE` | 1 | Lead | DoR check (§5.1). Worktree, branch, run files and dependencies. Baseline `verify` (§5.2) | `PLANNING`; `BLOCKED` if setup or the baseline fails. If the DoR fails, no run exists and Juan gets the list of what is missing |
| `PLANNING` | 2 | Architect | Writes `plan.md`. A product doubt is decided with the most conservative option consistent with the PRD and recorded as a clarification. Result `PLAN_READY` | `PLAN_APPROVAL` once `plan-lint` passes |
| `PLAN_APPROVAL` | 3 | Juan or Lead | Decision (§5.3) | `IMPLEMENTING` if approved; if rejected, round +1 and back to `PLANNING` (initial plan) or `PLAN_UPDATE` (plan change); `BLOCKED` on the third rejection |
| `IMPLEMENTING` | 4 | Engineer | The Lead launches a fresh Engineer for the next ready task (dependencies done, lowest ID first) or for a fix task | `IMPLEMENTING` if tasks remain; `PLAN_UPDATE` on `BLOCKED_PLAN`; `VERIFYING` when none remain; `BLOCKED` on `BLOCKED_TECH` |
| `PLAN_UPDATE` | 4 | Architect | Settles a task the plan couldn't resolve: appends a clarification or a plan change (§5.3) | `IMPLEMENTING` on `CLARIFICATION`; `PLAN_APPROVAL` on `PLAN_CHANGE`; `BLOCKED` on `CANNOT_RESOLVE` |
| `VERIFYING` | 5 | Scripts, then Architect | `verify`; if it passes, the Architect's review (§5.4) | `PR` on `PASS`; `FIXING` on a script failure or `CHANGES_REQUESTED` |
| `FIXING` | 5, 7 | Lead | Round +1 for the gate that failed. Applies the stop rules (§7). Turns blocking findings into fix tasks | `IMPLEMENTING`; `BLOCKED` |
| `PR` | 6 | Lead | Pushes. Opens the PR as a draft, or updates it, and writes the description (§3) | `QA` |
| `QA` | 7 | QA | Tests the PR (§5.5) | `WRAP_UP` on `PASS` or `CONCERNS`; `FIXING` on `FAIL` |
| `WRAP_UP` | 8 | Lead | Final PR description, `gh pr ready`, retro, commit of run documents | `READY` |
| `READY` | none | none | The PR is ready to merge. Juan reviews and merges | none |
| `BLOCKED` | any | Lead | Stops (§10): summary, branch kept, retro | none; resumable (§10) |

How state moves:

- On every transition the Lead updates `state.json`, appends a line to `progress.md`, and only then launches the next agent. The Lead keeps nothing in memory between steps: every step starts by reading `state.json`.
- `BLOCKED` can follow any state, not only those marked above: a limit is exceeded (§7), the plan hash no longer matches (§5.3), or a Lead step fails for a technical reason (a push, `gh`, a crashed script).
- Task statuses are `pending`, `in_progress`, `done`, `blocked` and `superseded` (replaced by an approved plan change). They live only in `state.json`; the plan has no checkboxes.
- Fix tasks (`F1`, `F2`…) are created by the Lead from blocking findings and live in `state.json`. The plan doesn't change for them.
- The format of `state.json` is in the team templates (`state.md`); the initial file is the `state.json` template.

- `progress.md` line, one per event, no prose: `2026-10-08T10:42Z IMPLEMENTING engineer T2 DONE commit=a1b2c3d tokens=18k tools=12 time=6m`. The format is in the `progress.md` template.

## 5. Gates

### 5.1 Definition of Ready (before the run exists)

- The Lead checks the PRD against `Definition of Ready.md`: the structure with the `dor-check` script, the content with its own judgment.
- The PRD must also be committed on the base branch, so the worktree has it.
- If anything fails, the Lead gives Juan the list of what is missing and stops. No worktree, branch or state file is created.

### 5.2 Setup and baseline

- The Lead creates the worktree, which gets `.env.local` through `.worktreeinclude`, and the run files. It runs `npm ci`, then `verify` on the untouched base.
- Both must pass, or the run ends `BLOCKED` with the path to the failing log. Fixing a red base is not the run's job.

### 5.3 Plan approval

1. The Architect runs `plan-lint` before returning. The Lead runs it again. A failure here counts as a rejected round.
2. Approver:
    - `human`: the Lead shows Juan a summary (tasks with their ACs and files, clarifications, lint result) and waits for approved, or rejected with a reason.
    - `lead`: the Lead applies its checklist. The scope matches the PRD with nothing missing or extra. No AC is dropped or weakened. The fixed decisions are respected. Each clarification is the conservative option and consistent with the PRD. Then the calibration list.
3. Rejected: the reason goes to the Architect. If Juan rejected, it is also appended to the calibration list, which the Lead's checklist includes and the Architect reads when it plans. The Architect revises and `rounds.plan_approval` goes up by 1. The third rejection ends the run `BLOCKED`.
4. Approved: the Lead records `plan_sha`, the length and hash of the whole `plan.md`. From then on the plan only grows at the end. Before every launch, and before it records a new `plan_sha` after a clarification or an approved plan change, the Lead checks that `plan.md` still starts with the content `plan_sha` covers. A mismatch ends the run `BLOCKED` (`plan_modified`).

Changes during a run:

- A **clarification** doesn't change tasks or how ACs are covered. The Architect appends an entry and the Engineer continues.
- A **plan change** alters tasks or AC coverage. The Architect appends an entry that adds tasks (with new IDs) or marks earlier ones superseded, and it goes through the same gate and counter as the plan.
- Entries are only appended, and only by the Architect. Their formats are in the plan template.
- Agents never edit `prd.md`. A plan change may reinterpret an AC conservatively but can't drop or weaken it. If an AC can't be met, the Architect returns `CANNOT_RESOLVE` and the run ends `BLOCKED`.
- Switching `plan_approval` to `lead` is Juan's call. The analysis proposes doing it after 3 consecutive plans approved without changes.

### 5.4 Verify

1. **Scripts.** The Lead runs `npm run verify` (repo contract) and reads its summary. Any failure goes to `FIXING`.
2. **Architect review**, only when the scripts pass. It checks the work against the plan and the PRD:
    - every AC is implemented and has a test whose title starts with its AC ID, unless the plan marks it as verified by QA only (the `ac-coverage` script lists the gaps);
    - the changes stay within the files the plan declares;
    - the contracts in the plan are respected;
    - any change that deletes or overwrites stored data, or uses admin keys, is called out, so QA doesn't run it against real data;
    - no evident quality problems.
3. The Architect writes `review.md`: the verdict and the findings (ID, blocking or not, AC or file, evidence, fix hint).
4. `CHANGES_REQUESTED` goes to `FIXING`. Only blocking findings become fix tasks. Non-blocking ones go to the PR description.

### 5.5 QA

- Entry: the PR is open as a draft and Verify has passed.
- QA runs the PR's code locally: `npm run dev` in the worktree, on the port the Lead gives it, against the real services in `.env.local`. It logs in as the QA user, tests every AC from the outside, judges the UX with the rubric, and stops the app.
- On the way it checks that login and the main page still work, since there are no E2E tests to catch regressions elsewhere.
- Real data: QA acts only through the UI, with its own user. It doesn't exercise the changes the PR description lists under "Not exercised against real data"; it lists them in its report for Juan.
- QA reads `prd.md`, the PR description and CLAUDE.md. It doesn't read the plan, the review or the code, so its judgment stays independent.
- Output: a PR comment with the evidence (errors and improvements, with screenshots when they help) and `qa-report.md`.
- `PASS`: every AC passes. `CONCERNS`: every AC passes, with non-blocking observations. `FAIL`: an AC fails or there is a blocking defect.
- If the app doesn't start on the PR branch but started on the baseline, that is a `FAIL`. A broken environment is `BLOCKED_TECH`.

## 6. Results

Every agent ends with one of these values (format in §8).

| Who | Value | Meaning | Lead does |
|---|---|---|---|
| Engineer | `DONE` | Task finished, its verification passes, committed | Next task, or Verify after the last |
| Engineer | `BLOCKED_PLAN` | The plan is wrong, ambiguous or incomplete for this task | `PLAN_UPDATE` |
| Any agent | `BLOCKED_TECH` | Something outside the plan and the product stops the work (environment, tooling, permissions) | `BLOCKED` |
| Architect, plan | `PLAN_READY` | `plan.md` written, no open questions | Lint, then `PLAN_APPROVAL` |
| Architect, update | `CLARIFICATION` | Tasks and AC coverage unchanged; entry appended | Relaunch the task |
| Architect, update | `PLAN_CHANGE` | Tasks or AC coverage change; entry appended | `PLAN_APPROVAL` |
| Architect, plan or update | `CANNOT_RESOLVE` | No option consistent with the PRD | `BLOCKED` |
| Architect, review | `PASS` | No blocking findings | `PR` |
| Architect, review | `CHANGES_REQUESTED` | At least one blocking finding | `FIXING` |
| QA | `PASS`, `CONCERNS`, `FAIL` | See §5.5 | `WRAP_UP` or `FIXING` |
| Approver | `APPROVED`, `REJECTED` plus reason | See §5.3 | `IMPLEMENTING` or back to the Architect |

## 7. Limits and stop conditions

| Limit | Value | Source |
|---|---|---|
| Rounds per gate | 2 each: plan approval, Verify, QA | Decided (R3) |
| Same failure twice in a row | Stop with `BLOCKED`, even with rounds left | Decided (R3) |
| Agent launches per run | 40, counted by a hook on the `Agent` tool | Mechanism decided (R3); initial value, to calibrate in the first retros |
| `maxTurns` per launch | Architect 40, Engineer 40, QA 60 | Initial values, to calibrate in the first retros |
| Unattended or cloud runs | `--max-turns`, `--max-budget-usd` and `--permission-prompts none` | Decided (R3, R4); values later |

How rounds count:

- A round is one trip back for rework. Each gate allows 2, so the third failure of the same gate ends the run `BLOCKED`.
- Counters are per run and never reset. Plan changes use the plan-approval counter.
- The counter goes up when the Lead enters `FIXING` (Verify, QA) or when a plan is rejected, whether by Juan, by the Lead or by `plan-lint`.
- Same failure twice: the Lead compares each failure with the previous one of the same gate and stops if they match. For scripts, the fingerprint is the failing check plus its first error line without paths, line numbers or timings. For `plan-lint`, its failing checks. For the review, the Finding lines of the blocking findings. For QA, the failing AC IDs, or the references of its blocking findings if no AC failed.

`BLOCKED` always records a reason in `state.json`: `intake_failed`, `rounds_exhausted`, `same_failure_twice`, `tech_blocker`, `cannot_resolve`, `limit_exceeded` or `plan_modified`.

## 8. Done and reports

R3 asks for a Definition of Done, a fixed output format and a turn limit per agent. The turn limits are in §7.

| Agent and step | Done means |
|---|---|
| Architect, plan | `plan.md` follows the template. Every AC is covered by at least one task. Every task has dependencies, files and a verification. No open questions: doubts are decided and recorded as clarifications. `plan-lint` passes |
| Architect, update | Entry appended with its kind decided. Nothing already in `plan.md` was edited |
| Architect, review | `review.md` written. Every finding has evidence and an AC or file reference |
| Engineer | Task done as planned, in the declared files. Tests added or updated, with AC IDs in their titles (unit or integration). The task's verification passes. One commit. Report returned |
| QA | Every AC exercised, or marked not testable with the reason. UX rubric applied. Screenshots attached to the PR comment. `qa-report.md` written |
| Lead | `state.json` and `progress.md` updated at every transition. PR description current. Retro written, also when `BLOCKED` |

Every subagent ends with a report of at most 10 lines. Details live in the artifacts; the Lead reads them only when it needs them.

```
RESULT: one value from §6
ARTIFACTS: paths written or changed, commit SHA if any
SUMMARY: 3 lines at most
NEEDS: only when blocked: what exactly is missing
```

## 9. Token rules (Pro plan)

- Each Engineer task is a new subagent with a clean context. Its prompt has the run id, the task ID and paths, never pasted content.
- Reports are short (§8). The Lead never reads code or diffs: it reads `state.json`, the tail of `progress.md` and result lines.
- Scripts write full logs to `.logs/`. The Lead reads the summary and a short excerpt; the Engineer gets the log path.
- The Architect reads what the plan needs: the PRD, CLAUDE.md and the code areas the PRD touches.
- QA batches its Playwright CLI commands and takes screenshots only as evidence.
- `progress.md` has one line per event. When the Agent tool reports usage (tokens, tool uses, duration), the Lead copies it into that line, and the retro adds it up per agent.

## 10. Ending and resuming

**Ending.** The Lead's last message to Juan has at most 15 lines: the outcome (`READY`, or `BLOCKED` with its reason), the PR link, the ACs that passed, the decisions taken without a human, non-blocking notes, rounds used and the retro link. After `READY` the Lead stops; Juan reviews and merges.

**`BLOCKED`.** The Lead writes a summary (what was done, where it stopped, why, what Juan can do), posts it in the PR if one exists (it stays a draft), commits the run documents and writes the retro. The branch is kept.

**Resuming a `BLOCKED` run.**

1. Juan reads the block summary: the Lead's last message, and the PR comment if a PR exists.
2. Juan fixes the cause (table below).
3. Juan starts the Lead again on the same run folder, with one line on what changed, for example "resume: gh is authenticated". The exact command is in the runbook (P12).
4. The Lead reads `state.json`, records Juan's line in `progress.md` and goes on from where it stopped. A task that was `in_progress` is launched again from scratch, and the new Engineer starts from the worktree as it was left.

| Reason | What Juan does | Where the run goes on |
|---|---|---|
| `tech_blocker` | Fixes the environment or the tooling: credentials, a command that isn't allowed… | The same state |
| `intake_failed` | Fixes `main` or the environment setup | Intake again |
| `rounds_exhausted`, `same_failure_twice` | Reads `review.md`, `qa-report.md` or the log. Then gives a hint, or fixes it himself with a commit on the branch | With a hint: the gate gets one more round, and its counter resets only if Juan says so. With his own fix: `VERIFYING`, or `PLAN_APPROVAL` at the plan gate |
| `cannot_resolve` | Changes the PRD. Only Juan can, and only while the run is stopped | `PLAN_UPDATE`: the Architect adapts the plan, and the change goes through plan approval |
| `limit_exceeded` | Raises the limit for this run, or splits the PRD | The same state |
| `plan_modified` | Restores the plan, or accepts the new version | Restored: the same state. Accepted: `PLAN_APPROVAL` |

- **When not to resume:** if the PRD changes a lot, or the branch is in bad shape, close the PR, delete the branch and start a new run.
- **Limitation:** `state.json` isn't in git, so a run can only resume on the machine that holds its worktree. That's fine for local v1; cloud will need to keep it somewhere else.

## 11. Scripts the protocol relies on

Deterministic checks keep judgment out of the cheap steps. `dor-check`, `plan-lint` and `ac-coverage` are written in P22; `preflight` in P15.

| Script | Used by | Checks |
|---|---|---|
| `dor-check` | Lead, intake | The structural part of the DoR |
| `plan-lint` | Architect, Lead | Each AC has a task; each task has a verification and its files; the contracts and decisions a task names exist; no dependency cycles; no open questions; unique IDs. With `--hash` it prints `plan_sha`; with `--check` it confirms that `plan.md` still starts with what `plan_sha` covers |
| `ac-coverage` | Lead, Architect | Lists each PRD AC with the tests whose title starts with its ID, and the ACs the plan marks as QA-only. The Lead uses it for the PR description and the Architect for the review |
| `preflight` | Lead, intake | The repo contract: commands exist, `.env.local` is in the worktree, `gh` is authenticated, Playwright browsers are installed (P15) |
| `verify` | Lead, Verify | The app's own command (repo contract) |

