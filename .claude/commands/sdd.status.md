---
description: Show current SDD feature status including branch, documents, and task progress.
handoffs:
  - label: Create Spec
    agent: sdd.specify
    prompt: Create a new feature specification
  - label: Create Plan
    agent: sdd.plan
    prompt: Create a plan for the current spec
  - label: Create Tasks
    agent: sdd.tasks
    prompt: Generate tasks from the plan
  - label: Implement
    agent: sdd.implement
    prompt: Start implementation
---

## Outline

Display the current state of the SDD workflow for the active feature.

## Execution

1. **Detect current branch**:

   ```bash
   BRANCH=$(git branch --show-current)
   ```

2. **Determine if on a feature branch**:
   - Feature branches start with a number (e.g., "001-feature-name")
   - If not on a feature branch, show: "Not on a feature branch"

3. **Check for spec directory**:

   ```bash
   SPEC_DIR="specs/$BRANCH"
   ```

4. **Scan for documents** in SPEC_DIR:
   - spec.md
   - plan.md
   - tasks.md
   - research.md
   - data-model.md
   - quickstart.md
   - contracts/ (directory)
   - checklists/ (directory)

5. **If tasks.md exists, analyze progress**:
   - Count total tasks: lines matching `- [ ]` or `- [x]` or `- [X]`
   - Count completed tasks: lines matching `- [x]` or `- [X]`
   - Count pending tasks: lines matching `- [ ]`
   - Identify phases and their completion status
   - Find current phase (first phase with incomplete tasks)

6. **If checklists/ exists, analyze checklist status**:
   - For each .md file in checklists/:
     - Count total items
     - Count completed items
     - Calculate completion percentage

7. **Display status report**:

   ```markdown
   # SDD Status

   ## Current Context

   | Item | Value |
   |------|-------|
   | Branch | `001-feature-name` |
   | Spec Directory | `specs/001-feature-name/` |

   ## Documents

   | Document | Status |
   |----------|--------|
   | spec.md | ✓ Exists |
   | plan.md | ✓ Exists |
   | tasks.md | ✗ Missing |
   | research.md | ✓ Exists |
   | data-model.md | ✓ Exists |
   | quickstart.md | ✗ Missing |
   | contracts/ | ✓ Exists (3 files) |
   | checklists/ | ✓ Exists (2 files) |

   ## Task Progress (if tasks.md exists)

   | Phase | Tasks | Completed | Status |
   |-------|-------|-----------|--------|
   | Phase 1: Setup | 5 | 5 | ✓ Complete |
   | Phase 2: Foundational | 8 | 8 | ✓ Complete |
   | Phase 3: User Story 1 | 12 | 7 | In Progress |
   | Phase 4: User Story 2 | 10 | 0 | Pending |
   | Phase 5: Polish | 6 | 0 | Pending |

   **Overall**: 20/41 tasks completed (49%)
   **Current Phase**: Phase 3 - User Story 1

   ## Checklists (if checklists/ exists)

   | Checklist | Completed | Total | Status |
   |-----------|-----------|-------|--------|
   | requirements.md | 8 | 10 | 80% |
   | ux.md | 5 | 5 | ✓ Complete |

   ## Suggested Next Step

   Based on current status, suggested command: `/sdd.implement 3`
   ```

8. **Suggest next command** based on state:
   - No spec.md → `/sdd.specify <description>`
   - Has spec.md, no plan.md → `/sdd.plan`
   - Has plan.md, no tasks.md → `/sdd.tasks`
   - Has tasks.md with incomplete tasks → `/sdd.implement [next-phase]`
   - All tasks complete → "Feature implementation complete! Consider creating a PR."

## Output Format

Always output a clean, formatted status report that gives the user a clear picture of:
1. Where they are in the workflow
2. What documents exist
3. How much progress has been made
4. What to do next
