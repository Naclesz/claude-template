# QA report · [run id]

<!--
QA: add one section per QA round, newest last, and never edit earlier rounds.
- Verdict: PASS (every AC passes), CONCERNS (every AC passes, with non-blocking observations) or FAIL (an AC fails or there is a blocking defect).
- Test from the outside, logged in as the QA user, only through the UI. Don't exercise the changes the PR description lists under "Not exercised against real data".
- If the app doesn't start on the PR branch but started on the baseline, that's a FAIL. A broken environment is BLOCKED_TECH.
- Finding IDs: Q[round]-[n], for example Q1-2. Screenshots go in the PR comment, not in git.
-->

## Round [n] · [YYYY-MM-DD] · [PASS · CONCERNS · FAIL]

- Build: `[head sha]` on `[branch]`, `npm run dev` on port [N]
- Smoke: login [pass · fail], main page [pass · fail]

### Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC-1.1 | [pass · fail · not testable] | [screenshot name · finding ID · reason] |

### UX

[One line per rubric item: pass, or the concern.]

### Not exercised

[What was skipped because it touches stored data, as listed in the PR description · or "None".]

### Findings

#### Q[n]-1 · [blocking · non-blocking] · [AC-1.2 · screen]

- Finding: [the observed behavior, in one line]
- Expected: [what the AC says]
- Steps: [1. … 2. …]
- Evidence: [screenshot name, console error or request]
