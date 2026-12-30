# Review · [run id]

<!--
Architect: add one section per Verify round, newest last, and never edit earlier rounds.
- Verdict: PASS (no blocking findings) or CHANGES_REQUESTED (at least one).
- Only blocking findings become fix tasks. Non-blocking ones go to the PR description.
- Finding IDs: R[round]-[n], for example R1-2.
- Keep evidence to a few lines; link logs instead of pasting them.
-->

## Round [n] · [YYYY-MM-DD] · [PASS · CHANGES_REQUESTED]

- Diff: `[base]...[head sha]`, [N] files
- `verify`: passed

### Checks

- ACs with tests: [all · gaps: AC-x.y, from ac-coverage]
- Changes within the plan's files: [yes · extra: path, and why]
- Contracts respected: [yes · CT-n broken in path]
- Deletes or overwrites stored data, or uses admin keys: [no · yes: what and where. QA won't exercise it against real data]

### Findings

#### R[n]-1 · [blocking · non-blocking] · [AC-1.2 · path:line]

- Finding: [what is wrong]
- Evidence: [a short code, test or log excerpt]
- Fix hint: [the smallest change that fixes it]
