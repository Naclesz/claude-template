# Plan · [Feature name]

<!--
Architect: write this plan from prd.md. Engineers read it one task at a time, each in a fresh context, so every task must stand on its own.
- English and short. No open questions: decide each product doubt with the most conservative option consistent with the PRD, and record it as a CL entry at the end.
- Tasks: one commit each, small (a few files plus their tests), ordered by dependencies. IDs T1, T2… never change.
- Every AC is covered by at least one task, or listed under "QA-only ACs" with the reason.
- Each task lists its ACs, dependencies, files (tests included), the contracts and decisions it relies on, and the commands that verify it. Mark [P] the tasks that could run in parallel; v1 ignores the mark.
- After approval the plan only grows: entries are appended at the end, and nothing already written changes, byte for byte. The Lead checks it before every launch.
- Run plan-lint before returning.
-->

PRD: [prd.md](prd.md)

## Summary

[2–4 lines: the approach, in plain words.]

## Scope

- In scope: [the stories this plan delivers: US-1, US-2…]
- Out of scope: [what the plan leaves out beyond the PRD's own list, and why · or "Nothing beyond the PRD"]
- NFRs: [NFR-1 → T3 · or "None"]

## Technical decisions

<!-- IDs D1, D2…, one line each. Tasks name the ones they rely on. Write "None" if there are none. -->

- D1 · [A decision the tasks rely on, and its reason]

## Contracts

<!-- Interfaces that more than one task, or the review, depends on: types, function signatures, API requests and responses, storage paths. Write "None" if there are none. -->

### CT-1 · [Name]

```ts
// [Type, signature, or request and response]
```

## Data safety

[Does any task delete or overwrite stored data, or use admin keys? "None", or the tasks and what they touch. QA won't exercise those paths against real data.]

## QA-only ACs

[ACs that no automated test can check, each with the reason · or "None".]

## Tasks

### T1 · [Title]

- ACs: [AC-1.1, AC-1.2 · or "none" for an enabling task]
- Depends on: [none · T-IDs]
- Files: [`path`, `path`; tests included]
- Contracts: [CT-1 · or "none"]
- Decisions: [D1 · or "none"]
- Verify: [`npm test -- [test path]`, `npm run typecheck`]

[What to do, in 2–6 bullets: behavior, edge cases and what the tests must check.]

### T2 [P] · [Title]

- ACs: [AC-2.1]
- Depends on: [T1]
- Files: [`path`]
- Contracts: [none]
- Decisions: [none]
- Verify: [`npm test -- [test path]`]

[What to do.]

## Clarifications and plan changes

<!--
Append-only, Architect only. Leave it empty until there's an entry.
- Clarification (CL-n): tasks and AC coverage stay the same; the Engineer goes on.
- Plan change (PC-n): tasks or AC coverage change, so it goes through plan approval. Add new tasks with new IDs and name the tasks it supersedes. Never drop or weaken an AC.
Whether a plan change was approved lives in state.json, not here.

Clarification format:

### CL-1 · [YYYY-MM-DD] · [during planning · from T3]
- Question: [what was unclear]
- Decision: [the most conservative option consistent with the PRD]
- Why: [one line]
- Affects: [AC-1.2, T3]

Plan change format:

### PC-1 · [YYYY-MM-DD] · from [T4]
- Problem: [why the approved plan doesn't work]
- Change: [adds T7 · supersedes T4]
- ACs: [how coverage changes; none is dropped or weakened]

#### T7 · [Title]
(same fields as any task)
-->
