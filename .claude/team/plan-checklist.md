# Plan checklist

<!--
Lead: when plan_approval is lead, check the plan, or a plan change, against every item below, including the Calibration lines. Approve only if all of them hold; otherwise reject, and the reason is the list of items that fail.
When Juan rejects a plan, append his reason to Calibration as one line: - YYYY-MM-DD · run id · reason. Lines are only appended; Juan removes the ones that no longer apply.
-->

1. The scope matches the PRD: every story in scope is planned, and nothing beyond the PRD is added.
2. Every AC is covered by a task or listed as QA-only with a reason. None is dropped, merged away or weakened.
3. The tasks respect the PRD's fixed decisions and the conventions in CLAUDE.md.
4. Each clarification is the most conservative option and is consistent with the PRD.
5. The tasks are small, a few files plus their tests, and each has its files, dependencies and `Verify` commands. No `Verify` command runs the app or calls the real services.
6. Data safety is filled in, and it names every task that deletes or overwrites stored data or uses admin keys.
7. A plan change explains why the approved plan doesn't work, and adds or supersedes tasks without dropping or weakening an AC.

## Calibration
