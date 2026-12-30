---
description: Execute the implementation plan by processing tasks defined in tasks.md with phase control.
---

## User Input

```text
$ARGUMENTS
```

You **MUST** consider the user input before proceeding (if not empty).

## Arguments

The command accepts optional arguments to control execution:

- **No arguments**: Show available phases and ask which to execute
- **Single phase**: `/sdd.implement 3` - Execute only phase 3
- **Phase range**: `/sdd.implement 2-4` - Execute phases 2, 3, and 4 with pause between each
- **Auto mode**: `/sdd.implement 3 --auto` - Execute phase 3 without pauses (for simple tasks)

## Outline

1. **Setup**: Detect current feature context:

   ```bash
   # Get current branch name
   BRANCH=$(git branch --show-current)

   # Derive paths from branch name
   SPEC_DIR="specs/$BRANCH"
   TASKS_FILE="$SPEC_DIR/tasks.md"
   ```

   - If not on a feature branch, ERROR: "Not on a feature branch. Run /sdd.specify first."
   - If tasks.md doesn't exist, ERROR: "No tasks.md found. Run /sdd.tasks first."

2. **Check checklists status** (if SPEC_DIR/checklists/ exists):
   - Scan all checklist files in the checklists/ directory
   - For each checklist, count:
     - Total items: All lines matching `- [ ]` or `- [X]` or `- [x]`
     - Completed items: Lines matching `- [X]` or `- [x]`
     - Incomplete items: Lines matching `- [ ]`
   - Create a status table:

     ```text
     | Checklist | Total | Completed | Incomplete | Status |
     |-----------|-------|-----------|------------|--------|
     | ux.md     | 12    | 12        | 0          | PASS   |
     | test.md   | 8     | 5         | 3          | FAIL   |
     | security.md | 6   | 6         | 0          | PASS   |
     ```

   - **If any checklist is incomplete**:
     - Display the table with incomplete item counts
     - **STOP** and ask: "Some checklists are incomplete. Do you want to proceed with implementation anyway? (yes/no)"
     - Wait for user response before continuing
     - If user says "no", halt execution
     - If user says "yes", proceed to step 3

   - **If all checklists are complete**: Automatically proceed to step 3

3. **Load and analyze the implementation context**:
   - **REQUIRED**: Read tasks.md for the complete task list and execution plan
   - **REQUIRED**: Read plan.md for tech stack, architecture, and file structure
   - **IF EXISTS**: Read data-model.md for entities and relationships
   - **IF EXISTS**: Read contracts/ for API specifications and test requirements
   - **IF EXISTS**: Read research.md for technical decisions and constraints
   - **IF EXISTS**: Read quickstart.md for integration scenarios

4. **Parse tasks.md and extract phases**:
   - Identify all phases (Phase 1, Phase 2, Phase 3, etc.)
   - For each phase, extract:
     - Phase number and name
     - Purpose/goal
     - All tasks with their IDs, parallel markers [P], and status ([ ] or [x])
     - Checkpoint criteria

5. **Handle arguments**:

   **No arguments provided**:
   - Display all phases with their status (completed tasks / total tasks)
   - Show which phases are available to execute
   - Ask: "Which phase(s) would you like to execute? (e.g., '3' or '2-4')"
   - Wait for user response

   **Single phase (e.g., "3")**:
   - Execute only that phase
   - After completion, STOP and report results
   - Ask: "Phase 3 complete. Continue to phase 4? (yes/no)"

   **Range (e.g., "2-4")**:
   - Execute phases in order: 2, then 3, then 4
   - After EACH phase, STOP and ask: "Phase N complete. Continue to phase N+1? (yes/no)"
   - If user says "no", halt and report progress

   **Auto mode (e.g., "3 --auto")**:
   - Execute the specified phase(s) without pausing
   - Only stop at the end or on error

6. **Execute phase tasks**:
   - For each task in the phase:
     - Skip if already marked [x] (completed)
     - If marked [P], can be executed in parallel with other [P] tasks
     - Execute the task according to its description
     - Mark as [x] in tasks.md immediately after completion
     - Report progress after each completed task

7. **Task execution rules**:
   - **Respect dependencies**: Run sequential tasks in order, parallel tasks [P] can run together
   - **Follow TDD approach**: If test tasks exist, execute them before implementation tasks
   - **File-based coordination**: Tasks affecting the same files must run sequentially
   - **Validation checkpoints**: Verify phase completion before proceeding

8. **Progress tracking and error handling**:
   - Report progress after each completed task
   - Halt execution if any non-parallel task fails
   - For parallel tasks [P], continue with successful tasks, report failed ones
   - Provide clear error messages with context for debugging
   - **IMPORTANT**: Always mark completed tasks as [x] in the tasks.md file

9. **Phase completion**:
   - After completing all tasks in a phase:
     - Update tasks.md to reflect all completed tasks
     - Report: tasks completed, any issues encountered
     - Run checkpoint validation (if defined for the phase)
     - Unless --auto mode: **STOP** and wait for user confirmation to continue

10. **Final validation** (after all requested phases):
    - Verify all targeted tasks are completed
    - Check that implemented features match the original specification
    - Report final status with summary of completed work
    - Suggest next steps (next phase, or verification steps)

## Execution Modes Summary

| Command | Behavior |
|---------|----------|
| `/sdd.implement` | Show phases, ask which to run |
| `/sdd.implement 3` | Run phase 3, then pause |
| `/sdd.implement 2-4` | Run 2, pause, run 3, pause, run 4 |
| `/sdd.implement 3 --auto` | Run phase 3 without pauses |
| `/sdd.implement 2-4 --auto` | Run phases 2-4 without pauses |

## Design Lens (conditional)

When executing tasks that build or reshape user-facing UI, and the `frontend-design` skill is available in your skill list, invoke it (via the Skill tool) as a lens for the visual craft — palette, typography, layout, and avoiding a templated / AI-generated look — following the design decisions already captured in plan.md rather than overriding them. For non-UI tasks (backend, data, config) or when the skill is unavailable, skip this silently.

## API Design Lens (conditional)

When executing tasks that build API endpoints or resolvers, and the `api-design-principles` skill is available in your skill list, invoke it (via the Skill tool) as a correctness lens for HTTP status codes, error-response format, pagination, and HTTP method semantics — following the contract already captured in plan.md and contracts/ rather than redesigning it. For non-API tasks or when the skill is unavailable, skip this silently.

## Important Notes

- This command assumes a complete task breakdown exists in tasks.md
- If tasks are incomplete or missing, suggest running `/sdd.tasks` first
- Always update tasks.md to mark completed tasks with [x]
- Use Claude Code's TaskCreate/TaskUpdate for internal progress tracking
- Pause between phases allows for code review and verification before continuing
