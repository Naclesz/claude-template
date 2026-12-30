---
description: Retrospective of agent-team runs. Reads a run's documents and proposes 1–3 concrete changes to the team, with evidence. Changes nothing until Juan approves.
argument-hint: "[docs/specs/run-id …]"
disable-model-invocation: true
---

# Team reflect

Run folders given: $ARGUMENTS

Review the agent-team run(s) and propose the changes to the team that would most improve the next run. Juan decides; you apply only what he approves.

The Lead already wrote `retro.md` with the facts. It never reads the plan, the review or the QA report, so its proposals rest on thin evidence. Your job is the judgment: find causes, not symptoms, and back every claim with evidence from the runs.

## 1. Find the runs

- Each argument is a run folder, `docs/specs/[run-id]`. If none was given, take the newest run that has a `retro.md`: the folder name starts with its date.
- A run that isn't merged yet lives in its worktree, `.claude/worktrees/[run-id]/docs/specs/[run-id]/`. Look there when the folder isn't in this checkout.
- With several runs, review them together and look for what repeats.

## 2. Read in this order, and stop when you have enough

1. `retro.md` and `progress.md`: outcome, rounds, launches, usage, failures and their fingerprints.
2. `review.md` and `qa-report.md`. From `plan.md`, the sections "Clarifications and plan changes" and "QA-only ACs", and any part a failure points to, such as a task's `Verify` line. Read `prd.md` only when a finding depends on how an AC is worded.
3. If the run's worktree still exists:
   - from `.claude/worktrees/[run-id]/.logs/guard.log`, only the lines that matter, with Bash and without opening the file: `grep -E ' (deny|no-decision)( |$)' .claude/worktrees/[run-id]/.logs/guard.log`. The file holds every command of the run;
   - `state.json`, beside the run documents in the worktree;
   - the logs in `.logs/` that a failure line in `progress.md` points to.

   If the worktree is gone, use the Guard section of the retro, and say so in the report.
4. The Calibration section of `.claude/team/plan-checklist.md`.

Don't read code or diffs unless a proposal depends on them. Never open `.env*` files or `.claude/settings.local.json`.

## 3. Look for

- **What worked:** gates passed at the first attempt, and instructions, templates or scripts that did their job.
- **What didn't:**
  - rounds spent and failures that repeated (the same fingerprint), and why;
  - for a `BLOCKED` run, its reason, and whether a change to the team would have avoided it;
  - review findings or QA failures that the plan or an agent's instructions should have prevented;
  - plans Juan rejected, and clarifications that the PRD should have answered;
  - launches close to the limit, tool uses close to an agent's `maxTurns` (a report cut short ends the run with `limit_exceeded`), and heavy token use per agent;
  - commands the guard denied (an agent tried what its role forbids) or left without a decision (they asked Juan, often because an allow rule is missing).
- **What to save:** a fact about the app that the agents lacked (the app's `CLAUDE.md`, usually Project map or Gotchas); a check that a person or the review did by hand and a script could do; a PRD gap that comes back (PRD template or Definition of Ready).
- **What to tune:** an agent's instructions, the limits in `TEAM.md` (`maxTurns`, launches, rounds), a template, the guard's command lists, the plan checklist.

## 4. Propose

- 1 to 3 changes, ranked by their effect on the next run. Fewer is fine, and none is fine if nothing earns it.
- Each change touches one file, and two changes may touch the same one. Give the exact text (lines to add, or old → new), the evidence from these runs (a file and line, or the `progress.md` line), the effect you expect and its risk.
- Before you write the exact text, read the part of the file you change, so that old → new matches it.
- Choose the smallest change that removes the cause: a line in an agent or in `CLAUDE.md` before a new rule in `TEAM.md`, and a deterministic check before more instructions.
- Say whether you agree with each of the retro's proposed changes. Build on the ones you agree with instead of repeating them.
- For `.claude/hooks/guard.mjs` or `.claude/team/scripts/`, describe the change and the selftest case it needs. Write the code only once Juan approves it.
- To know what the guard does with a command, ask it instead of reading `guard.mjs`. This prints its decision for a role, and `null` means no decision (Claude Code asks Juan; an unattended run denies):

  ```bash
  node -e 'import("./.claude/hooks/guard.mjs").then(g=>console.log(JSON.stringify(g.decide({hook_event_name:"PreToolUse",tool_name:"Bash",tool_input:{command:process.argv[1]},agent_type:process.argv[2],cwd:process.cwd()}))))' '[command]' [role]
  ```
- Never propose lowering a bar: coverage thresholds, skipped tests, weaker gates, wider access to secrets.
- Leave out one-off failures with no cause in the team; mention them in one line if they matter.

## 5. Report

In the chat, at most 40 lines, in Juan's language and in this shape. Text meant for the team's files stays in English.

```
Team reflect · [run ids]
[One line from the retro: outcome · rounds · launches · tokens]

Worked
- [at most 3, each with its evidence]
Didn't
- [at most 3, each with its evidence]

Proposed changes
1. [file] · [the change in one line]
   Evidence: … · Effect: … · Risk: …
   [the exact text]

Retro's proposals: [for each, agree or not, and why, in one line]
Watch: [what you left out: one-off failures, values close to a limit · or "nothing"]

plan_approval: [N] plans in a row approved by Juan without a rejection.
```

For the last line, go through all the runs in `docs/specs/` and in the worktrees, newest first. Count the runs started with `plan_approval=human` (the `started` line of `progress.md`) whose retro shows 0 plan approval rounds, and stop at the first one that doesn't. Skip runs started with `plan_approval=lead` and runs without a retro, and count each run once, even if it is both in `docs/specs/` and in its worktree. The analysis proposes switching to `plan_approval=lead` after 3; it's Juan's call.

Then ask Juan which changes to apply.

## 6. Apply what Juan approves

- Apply exactly what he approved, and nothing else. Don't commit or push.
- After changing `guard.mjs` or a script, run its selftest: `node .claude/hooks/guard.selftest.mjs` or `node .claude/team/scripts/selftest.mjs`.
- Append this to the `retro.md` of the newest run reviewed:

  ```
  ## After review

  [YYYY-MM-DD] · /team-reflect
  1. [the change] · applied | declined: [Juan's reason] | later
  ```

- End with `git status --short` and the list of team files you changed (`.claude/agents/`, `.claude/team/`, `.claude/hooks/`, `.claude/commands/`, `.claude/settings.json`). They come from claude-template, so Juan carries the changes there.
