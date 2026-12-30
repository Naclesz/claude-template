# Retro · [run id]

<!--
Lead: write it at wrap-up, and also when the run ends BLOCKED. Facts first, taken from state.json and progress.md, then 1–3 proposed changes. None is applied without Juan's approval.
-->

- Outcome: [READY · BLOCKED (reason)]
- PR: [#N · none]
- Time: [start → end, total]
- Agent launches: [N] of [limit]
- Rounds: plan approval [n]/2 · Verify [n]/2 · QA [n]/2

## Consumption

<!-- Sums from progress.md. Write "n/a" where the Agent tool reported nothing. The Lead's own usage isn't measured. -->

| Agent | Launches | Tokens | Tool uses |
|---|---|---|---|
| Architect | [n] | [sum] | [sum] |
| Engineer | [n] | [sum] | [sum] |
| QA | [n] | [sum] | [sum] |

## Guard

<!--
From .logs/guard.log, with these two commands. A command with no decision asked Juan for permission.
awk '/ deny /{d++} / no-decision /{n++} END{print "denied " d+0 " · no decision " n+0}' .logs/guard.log
grep ' no-decision | ' .logs/guard.log | cut -d'|' -f2- | sort | uniq -c | sort -rn | head -5
-->

- [denied N · no decision N]
- Asked Juan, most frequent first: [count × command; … · or "none"]

## What worked

- [Fact, with evidence from this run]

## What didn't

- [Fact, with evidence from this run]

## Proposed changes

1. **[Agent, template, hook or doc]** · [the change] · [why, with evidence from this run]

## Calibration

[Each reason Juan gave when rejecting the plan, and the line it added to the calibration list · or "None".]
