# state.json

<!--
Reference for the Lead and the scripts. The Lead is the only writer: it updates state.json at every transition, before launching the next agent, and starts every step by reading it. The file is gitignored. The initial version is the state.json template next to this file.
-->

| Field | Values | Changes when |
|---|---|---|
| `run_id` | The run folder name, `[YYYY-MM-DD]-[slug]` | Intake |
| `status` | `INTAKE`, `PLANNING`, `PLAN_APPROVAL`, `IMPLEMENTING`, `PLAN_UPDATE`, `VERIFYING`, `FIXING`, `PR`, `QA`, `WRAP_UP`, `READY` or `BLOCKED` | Every transition |
| `plan_approval` | `human` or `lead` | Launch |
| `base`, `branch` | The base branch, and `agent/[run id]` | Intake |
| `pr` | The PR number, or `null` | Phase 6 |
| `plan_sha` | `[bytes]:[hash]` of the whole `plan.md`, from `plan-lint --hash`, or `null` | Each approval of the plan or a plan change, and each clarification. `null` when Juan accepts or fixes the plan himself on resume |
| `pending_approval` | `plan`, a plan change ID such as `PC-2`, or `null` | Entering and leaving `PLAN_APPROVAL` |
| `tasks` | Task ID → `pending`, `in_progress`, `done`, `blocked` or `superseded` | Each launch and result; each approved plan change |
| `fix_tasks` | List of fix tasks (format below) | `FIXING`, and each fix result |
| `plan_changes` | Plan change ID → `pending`, `approved` or `rejected` | Each plan change and its decision |
| `rounds` | Rework rounds used per gate: `plan_approval`, `verify`, `qa` | Each rejection, and each entry into `FIXING` |
| `last_failure` | Gate → `{round, fingerprint}` of its last failure; empty at the start. Gates: `plan` (plan-lint), `verify`, `review`, `qa` | Each failure (TEAM.md §7) |
| `blocked` | `{reason, state, detail, at}`, or `null` | Entering `BLOCKED`; cleared on resume |
| `limits` | `agent_launches`: 40 by default. Juan may raise it for one run | Intake; resume |
| `started_at`, `updated_at` | UTC timestamps | Intake; every write |

Rules:

- `blocked.reason` is one of `intake_failed`, `rounds_exhausted`, `same_failure_twice`, `tech_blocker`, `cannot_resolve`, `limit_exceeded` or `plan_modified`. `blocked.state` is the state where the run stopped, so a resume knows where to go on.
- A fix task is `{ "id": "F1", "source": "review", "round": 1, "refs": ["R1-2"], "summary": "…", "files": ["…"], "status": "pending" }`. `source` is `verify`, `review` or `qa`; `status` uses the task values. It also gets a `hint` when Juan gives one on resume.
- Only one task or fix task is `in_progress` at a time.
- After a resume, `blocked` goes back to `null`, and `status` takes the value the resume table in TEAM.md §10 gives.

Example, in the middle of a run:

```json
{
  "run_id": "2026-10-10-log-chat-questions",
  "status": "IMPLEMENTING",
  "plan_approval": "human",
  "base": "main",
  "branch": "agent/2026-10-10-log-chat-questions",
  "pr": 12,
  "plan_sha": "2140:9f2c4e1a5b3d7c08",
  "pending_approval": null,
  "tasks": { "T1": "done", "T2": "done", "T3": "done", "T4": "done" },
  "fix_tasks": [
    { "id": "F1", "source": "qa", "round": 1, "refs": ["Q1-1"], "summary": "Empty question is saved", "files": ["app/api/questions/route.ts"], "status": "in_progress" }
  ],
  "plan_changes": {},
  "rounds": { "plan_approval": 0, "verify": 0, "qa": 1 },
  "last_failure": { "qa": { "round": 1, "fingerprint": "AC-1.2" } },
  "blocked": null,
  "limits": { "agent_launches": 40 },
  "started_at": "2026-10-10T09:02Z",
  "updated_at": "2026-10-10T12:41Z"
}
```
