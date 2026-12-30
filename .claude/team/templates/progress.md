# Progress · [run id]

<!--
Lead: append one line per event and never edit earlier lines. No prose.
Fields, separated by spaces: UTC time, state, actor, the task, fix task or plan change ID when there is one, event, then details as key=value.
- Actors: lead, architect, engineer, qa, juan, script.
- Events: the result values in TEAM.md §6, plus started, launched, approved, rejected, verify (followed by pass or fail), pr, created, blocked, resumed, ready.
- When the Agent tool reports usage, copy it: tokens=, tools= (tool uses), time=. The retro adds them up per agent.

Examples:
2026-10-10T09:02Z INTAKE lead started plan_approval=human base=main
2026-10-10T09:05Z PLANNING architect launched
2026-10-10T09:31Z PLANNING architect PLAN_READY tasks=6 tokens=41k tools=18 time=26m
2026-10-10T09:40Z PLAN_APPROVAL juan approved
2026-10-10T09:42Z IMPLEMENTING engineer T1 DONE commit=a1b2c3d tokens=18k tools=12 time=6m
2026-10-10T10:30Z VERIFYING script verify fail step=coverage log=.logs/coverage.log
2026-10-10T10:31Z FIXING lead F1 created source=verify round=1
2026-10-10T11:15Z BLOCKED lead blocked reason=tech_blocker state=QA
2026-10-10T16:20Z QA juan resumed note="gh is authenticated"
-->
