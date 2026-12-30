# Spec-Driven Development (SDD) Guide

A comprehensive guide to using Spec-Driven Development for feature implementation with Claude Code.

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Overview](#2-system-overview)
3. [Directory Structure](#3-directory-structure)
4. [Commands Reference](#4-commands-reference)
5. [Document Reference](#5-document-reference)
6. [Getting Started](#6-getting-started)
7. [Workflows](#7-workflows)
8. [Best Practices](#8-best-practices)
9. [Design Integration](#9-design-integration)

---

## 1. Introduction

### What is SDD?

Spec-Driven Development (SDD) is a structured methodology for building features using AI-assisted development. It emphasizes:

- **Specification First**: Define what you're building before how
- **User-Focused Design**: Center all decisions around user value
- **Incremental Delivery**: Build in testable, deployable increments
- **Quality Gates**: Validate at each stage before proceeding

### Philosophy

SDD follows a linear flow from idea to implementation:

```
Idea → Spec → Plan → Tasks → Implement
```

Each stage produces artifacts that inform the next, creating a clear audit trail from requirements to code.

### Benefits

| Benefit | Description |
|---------|-------------|
| **Clarity** | Explicit requirements reduce ambiguity and rework |
| **Traceability** | Every task traces back to a user story and requirement |
| **Quality** | Built-in checkpoints catch issues early |
| **Collaboration** | Clear artifacts enable async work and handoffs |
| **Incremental Value** | Each user story is independently testable and deployable |

---

## 2. System Overview

### Complete Workflow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        SDD WORKFLOW                                      │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   ┌──────────────┐                                                       │
│   │   /specify   │  User describes feature in natural language           │
│   │              │  → Creates branch (NNN-feature-name)                  │
│   │              │  → Generates spec.md with user stories                │
│   └──────┬───────┘                                                       │
│          │                                                               │
│          ▼                                                               │
│   ┌──────────────┐                                                       │
│   │   /clarify   │  (Optional) Resolve ambiguities                       │
│   │              │  → Up to 5 targeted questions                         │
│   │              │  → Updates spec.md with answers                       │
│   └──────┬───────┘                                                       │
│          │                                                               │
│          ▼                                                               │
│   ┌──────────────┐                                                       │
│   │    /plan     │  Technical planning phase                             │
│   │              │  → Generates research.md (decisions)                  │
│   │              │  → Generates data-model.md (entities)                 │
│   │              │  → Generates contracts/ (API specs)                   │
│   │              │  → Generates quickstart.md (setup guide)              │
│   └──────┬───────┘                                                       │
│          │                                                               │
│          ▼                                                               │
│   ┌──────────────┐                                                       │
│   │   /tasks     │  Task breakdown                                       │
│   │              │  → Generates tasks.md                                 │
│   │              │  → Phases organized by user story                     │
│   │              │  → Parallel execution markers [P]                     │
│   └──────┬───────┘                                                       │
│          │                                                               │
│          ▼                                                               │
│   ┌──────────────┐                                                       │
│   │  /implement  │  Execute tasks by phase                               │
│   │              │  → Phase-by-phase execution                           │
│   │              │  → Progress tracking in tasks.md                      │
│   │              │  → Checkpoints between phases                         │
│   └──────────────┘                                                       │
│                                                                          │
│   ┌──────────────┐                                                       │
│   │   /status    │  Check progress anytime                               │
│   │              │  → Shows document status                              │
│   │              │  → Shows task completion                              │
│   │              │  → Suggests next command                              │
│   └──────────────┘                                                       │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### File Relationships

```
specs/NNN-feature-name/
│
├── spec.md ◄────────────── Created by /specify
│       │                   User stories, requirements, success criteria
│       │
│       ▼
├── plan.md ◄────────────── Created by /plan
│       │                   Tech stack, architecture, structure
│       │
│       ├──► research.md     Technical decisions and rationale
│       ├──► data-model.md   Entity definitions and relationships
│       ├──► quickstart.md   Setup guide and test scenarios
│       └──► contracts/      API specifications
│
└── tasks.md ◄───────────── Created by /tasks
        │                   Phased task breakdown
        │
        ▼
    [Implementation]         Executed by /implement
```

---

## 3. Directory Structure

SDD uses three directories to organize its components:

### `.sdd/` - System Configuration

Contains templates and project standards.

```
.sdd/
├── constitution.md          # Project standards and quality gates
└── templates/
    ├── spec-template.md     # Feature specification template
    ├── plan-template.md     # Implementation plan template
    └── tasks-template.md    # Task breakdown template
```

**constitution.md**: Defines project-specific coding standards, testing requirements, performance targets, and quality gates. This is checked during `/plan` to ensure compliance.

### `.claude/commands/` - Skill Files

Contains the 6 SDD command definitions for Claude Code.

```
.claude/commands/
├── sdd.specify.md           # /sdd.specify command
├── sdd.clarify.md           # /sdd.clarify command
├── sdd.plan.md              # /sdd.plan command
├── sdd.tasks.md             # /sdd.tasks command
├── sdd.implement.md         # /sdd.implement command
└── sdd.status.md            # /sdd.status command
```

### `specs/` - Feature Specifications

Contains all feature specifications, organized by feature.

```
specs/
├── 001-user-authentication/
│   ├── spec.md
│   ├── plan.md
│   ├── tasks.md
│   ├── research.md
│   ├── data-model.md
│   ├── quickstart.md
│   ├── contracts/
│   │   └── api-schema.ts
│   └── checklists/
│       └── requirements.md
│
├── 002-recipe-management/
│   └── ...
│
└── 003-search-feature/
    └── ...
```

---

## 4. Commands Reference

### /sdd.specify

**Purpose**: Create a feature specification from a natural language description.

**Usage**:
```
/sdd.specify <feature description>
```

**Example**:
```
/sdd.specify A recipe organizer app with tags for categorization
```

**What it does**:
1. Generates a concise branch name (e.g., `001-recipe-organizer`)
2. Checks existing branches/specs to determine next number
3. Creates the feature branch from main
4. Creates `specs/NNN-feature-name/` directory
5. Generates `spec.md` using the template
6. Creates quality checklist in `checklists/requirements.md`
7. Validates spec completeness

**Output**:
- `specs/NNN-feature-name/spec.md`
- `specs/NNN-feature-name/checklists/requirements.md`

**Key sections in spec.md**:
- User Stories (prioritized P1, P2, P3)
- Acceptance Scenarios (Given/When/Then)
- Functional Requirements
- Success Criteria (measurable outcomes)

**Design lens** (UI features only): if the `product-designer` skill is installed, it sharpens user scenarios and UX success criteria. The spec stays technology-agnostic — no tokens or colors. See [Design Integration](#9-design-integration).

---

### /sdd.clarify

**Purpose**: Identify and resolve ambiguities in the specification.

**Usage**:
```
/sdd.clarify [focus area]
```

**Example**:
```
/sdd.clarify authentication flow
```

**What it does**:
1. Loads the current spec from the feature branch
2. Performs structured ambiguity scan across categories:
   - Functional Scope & Behavior
   - Domain & Data Model
   - Interaction & UX Flow
   - Non-Functional Requirements
   - Integration & Dependencies
   - Edge Cases
3. Generates up to 5 prioritized clarification questions
4. Presents questions one at a time with recommendations
5. Updates spec.md with answers in a Clarifications section

**Output**:
- Updated `spec.md` with resolved ambiguities
- Coverage summary table

**When to use**:
- Before `/plan` when requirements have gaps
- When multiple interpretations are possible
- For complex features with unclear scope

**Design lens** (UI features only): if the `product-designer` skill is installed, it enriches the *Interaction & UX Flow* branch of the ambiguity scan. See [Design Integration](#9-design-integration).

---

### /sdd.plan

**Purpose**: Generate technical planning documents from the specification.

**Usage**:
```
/sdd.plan [tech stack context]
```

**Example**:
```
/sdd.plan React/Vite/Firebase stack
```

**What it does**:
1. Loads spec.md and constitution.md
2. Creates plan.md with technical context
3. Validates against constitution quality gates
4. **Phase 0**: Generates research.md (technical decisions)
5. **Phase 1**: Generates design artifacts:
   - data-model.md (entities and relationships)
   - contracts/ (API specifications)
   - quickstart.md (setup and test scenarios)

**Output**:
- `plan.md` - Implementation plan
- `research.md` - Technical decisions
- `data-model.md` - Entity definitions
- `quickstart.md` - Setup guide
- `contracts/` - API specifications

**Design lens** (UI features only): if the `product-designer` skill is installed, component structure, interaction states, and accessibility are woven into the existing artifacts (no new files). See [Design Integration](#9-design-integration).

**API design lens** (API features only): if the `api-design-principles` skill is installed, it shapes the `contracts/` — resource modeling, HTTP/GraphQL semantics, versioning, pagination, and error format. See [Design Integration](#9-design-integration).

---

### /sdd.tasks

**Purpose**: Generate a phased task breakdown from planning documents.

**Usage**:
```
/sdd.tasks [options]
```

**Example**:
```
/sdd.tasks with TDD approach
```

**What it does**:
1. Loads plan.md and spec.md (required)
2. Optionally loads data-model.md, contracts/, research.md
3. Organizes tasks by user story for independent implementation
4. Generates phases:
   - Phase 1: Setup (project initialization)
   - Phase 2: Foundational (blocking prerequisites)
   - Phase 3+: User Stories (in priority order)
   - Final Phase: Polish & cross-cutting concerns

**Output**:
- `tasks.md` with:
  - Checkboxed task list
  - Task IDs (T001, T002, ...)
  - Parallel markers [P]
  - User story labels [US1], [US2]
  - File paths for each task
  - Dependency graph
  - Execution strategy

**Task format**:
```
- [ ] T001 [P] [US1] Create User model in src/models/user.py
```

**Design lens** (UI features only): if the `product-designer` skill is installed, UI tasks gain component breakdown, interaction states, and accessibility acceptance criteria — still in strict checklist format. See [Design Integration](#9-design-integration).

---

### /sdd.implement

**Purpose**: Execute tasks from tasks.md with phase control.

**Usage**:
```
/sdd.implement [phase] [--auto]
```

**Examples**:
```
/sdd.implement              # Show phases, ask which to run
/sdd.implement 3            # Run phase 3, then pause
/sdd.implement 2-4          # Run phases 2, 3, 4 with pauses
/sdd.implement 3 --auto     # Run phase 3 without pauses
```

**What it does**:
1. Loads tasks.md and all planning documents
2. Checks checklist status (warns if incomplete)
3. Parses phases and their tasks
4. Executes tasks in order:
   - Sequential tasks run one at a time
   - Parallel [P] tasks can run together
5. Marks completed tasks as [x] in tasks.md
6. Pauses between phases for review (unless --auto)

**Execution modes**:

| Command | Behavior |
|---------|----------|
| `/sdd.implement` | Show phases, ask which to run |
| `/sdd.implement 3` | Run phase 3, then pause |
| `/sdd.implement 2-4` | Run 2, pause, run 3, pause, run 4 |
| `/sdd.implement 3 --auto` | Run phase 3 without pauses |

**Design lens** (UI tasks only): if the `frontend-design` skill is installed, it guides the visual craft — palette, typography, layout — following the design decisions already captured in plan.md. See [Design Integration](#9-design-integration).

**API design lens** (API tasks only): if the `api-design-principles` skill is installed, it keeps status codes, error format, and pagination correct while building endpoints — following the contract in plan.md. See [Design Integration](#9-design-integration).

---

### /sdd.status

**Purpose**: Show current progress and suggest next steps.

**Usage**:
```
/sdd.status
```

**What it does**:
1. Detects current branch
2. Scans for existing documents
3. Analyzes task progress (if tasks.md exists)
4. Analyzes checklist completion (if checklists/ exists)
5. Suggests next command based on current state

**Output example**:
```markdown
# SDD Status

## Current Context
| Item | Value |
|------|-------|
| Branch | `001-recipe-organizer` |
| Spec Directory | `specs/001-recipe-organizer/` |

## Documents
| Document | Status |
|----------|--------|
| spec.md | ✓ Exists |
| plan.md | ✓ Exists |
| tasks.md | ✓ Exists |

## Task Progress
| Phase | Tasks | Completed | Status |
|-------|-------|-----------|--------|
| Phase 1: Setup | 5 | 5 | ✓ Complete |
| Phase 2: Foundational | 8 | 3 | In Progress |

**Overall**: 8/41 tasks completed (20%)
**Current Phase**: Phase 2 - Foundational

## Suggested Next Step
`/sdd.implement 2`
```

---

## 5. Document Reference

### spec.md - Feature Specification

The source of truth for what the feature does.

**Key sections**:

| Section | Purpose |
|---------|---------|
| User Stories | Prioritized user journeys (P1, P2, P3) |
| Acceptance Scenarios | Given/When/Then test cases |
| Functional Requirements | Specific capabilities (FR-001, FR-002) |
| Key Entities | Data objects involved |
| Success Criteria | Measurable outcomes (SC-001, SC-002) |
| Assumptions | Documented defaults |
| Out of Scope | Explicitly excluded features |

**User Story format**:
```markdown
### User Story 1 - [Title] (Priority: P1)

[Description]

**Why this priority**: [Value explanation]

**Independent Test**: [How to test this story alone]

**Acceptance Scenarios**:
1. **Given** [state], **When** [action], **Then** [outcome]
```

---

### plan.md - Implementation Plan

Technical blueprint for the feature.

**Key sections**:

| Section | Purpose |
|---------|---------|
| Summary | Primary requirement + technical approach |
| Technical Context | Language, dependencies, storage, testing |
| Constitution Check | Quality gate validation |
| Project Structure | File organization |
| Complexity Tracking | Justified violations |

---

### tasks.md - Task Breakdown

Executable checklist organized by user story.

**Phase structure**:
- **Phase 1**: Setup (project initialization)
- **Phase 2**: Foundational (blocking prerequisites)
- **Phase 3+**: User Stories in priority order
- **Final Phase**: Polish & cross-cutting concerns

**Task format**:
```
- [ ] T001 [P] [US1] Description with file path
```

| Component | Meaning |
|-----------|---------|
| `- [ ]` | Checkbox (unchecked) |
| `T001` | Task ID |
| `[P]` | Parallelizable (optional) |
| `[US1]` | User Story label (for story phases) |
| Description | Action with exact file path |

---

### research.md - Technical Decisions

Documents technology choices and rationale.

**Format**:
```markdown
## [Decision Area]

**Decision**: [What was chosen]
**Rationale**: [Why this choice]
**Alternatives Considered**: [What else was evaluated]
```

---

### data-model.md - Entity Definitions

Defines data structures and relationships.

**Includes**:
- Entity names and descriptions
- Field definitions with types
- Validation rules
- Relationships between entities
- State transitions (if applicable)

---

### quickstart.md - Setup Guide

Instructions for getting the feature running.

**Includes**:
- Prerequisites
- Setup steps
- Key integration scenarios
- Test validation steps

---

### contracts/ - API Specifications

Technical contracts for integration points.

**May include**:
- OpenAPI/Swagger specifications
- GraphQL schemas
- TypeScript interfaces
- Database schemas
- Firestore rules

---

### checklists/ - Quality Validation

Checklists for validating quality at each stage.

**Common checklists**:
- `requirements.md` - Spec quality validation
- `ux.md` - User experience checklist
- `security.md` - Security validation
- `test.md` - Test coverage checklist

---

## 6. Getting Started

### Fresh Project Setup

Add SDD to a new project:

**Step 1: Create the SDD directory structure**

```bash
mkdir -p .sdd/templates
mkdir -p .claude/commands
mkdir -p specs
```

**Step 2: Create constitution.md**

Create `.sdd/constitution.md` with your project standards:

```markdown
# Project Constitution

## Core Principles

### Code Quality
- [Your coding standards]
- [Linting requirements]
- [Type checking rules]

### Testing Standards
- [Coverage requirements]
- [Test types required]
- [Testing framework]

### Performance Requirements
- [Performance targets]
- [Bundle size limits]

## Technology Standards

| Category | Technology | Version |
|----------|------------|---------|
| Language | [Language] | [Version] |
| Framework | [Framework] | [Version] |
| Testing | [Test framework] | [Version] |

## Quality Gates
1. [Gate 1]
2. [Gate 2]
3. [Gate 3]
```

**Step 3: Copy templates**

Copy the three template files to `.sdd/templates/`:
- `spec-template.md`
- `plan-template.md`
- `tasks-template.md`

**Step 4: Copy skill files**

Copy the six command files to `.claude/commands/`:
- `sdd.specify.md`
- `sdd.clarify.md`
- `sdd.plan.md`
- `sdd.tasks.md`
- `sdd.implement.md`
- `sdd.status.md`

**Step 5: Update CLAUDE.md**

Add SDD documentation to your `CLAUDE.md`:

```markdown
## Spec-Driven Development

This project uses SDD for feature development.

### Commands
| Command | Purpose |
|---------|---------|
| `/sdd.specify <desc>` | Create spec from description |
| `/sdd.clarify` | Clarify requirements |
| `/sdd.plan` | Generate technical plan |
| `/sdd.tasks` | Generate task breakdown |
| `/sdd.implement [phase]` | Execute by phase |
| `/sdd.status` | View progress |

### Workflow
1. `/sdd.specify "feature"` - Creates branch and spec
2. `/sdd.clarify` (optional) - Resolve ambiguities
3. `/sdd.plan` - Generate artifacts
4. `/sdd.tasks` - Create task breakdown
5. `/sdd.implement` - Execute tasks
```

---

### Adopting SDD in an Existing Project

Add SDD to a project that already has code:

**Step 1: Install SDD structure**

Follow steps 1-5 from Fresh Project Setup.

**Step 2: Create constitution from existing standards**

Review your existing:
- Code style guides
- Test requirements
- Performance targets
- CI/CD checks

Document these in `.sdd/constitution.md`.

**Step 3: Start using SDD for new features**

Begin with your next feature:

```
/sdd.specify <new feature description>
```

**Optional: Document existing features**

For existing features you want to enhance:

1. Create a spec directory: `specs/000-existing-feature/`
2. Write a retrospective spec.md documenting current behavior
3. Use `/sdd.plan` when making changes

---

## 7. Workflows

### New Feature Development

Complete workflow from idea to implementation:

```
┌─────────────────────────────────────────────┐
│ 1. Start with /sdd.specify                  │
├─────────────────────────────────────────────┤
│                                             │
│ /sdd.specify A user dashboard showing       │
│ recent activity and quick actions           │
│                                             │
│ → Creates branch: 002-user-dashboard        │
│ → Generates spec.md with user stories       │
│ → Creates requirements checklist            │
│                                             │
└─────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────┐
│ 2. (Optional) Clarify with /sdd.clarify     │
├─────────────────────────────────────────────┤
│                                             │
│ /sdd.clarify activity types                 │
│                                             │
│ → Q1: What activities should be tracked?   │
│ → Q2: How far back should history go?      │
│ → Updates spec.md with answers             │
│                                             │
└─────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────┐
│ 3. Plan with /sdd.plan                      │
├─────────────────────────────────────────────┤
│                                             │
│ /sdd.plan React/Firebase                    │
│                                             │
│ → Generates research.md                     │
│ → Generates data-model.md                   │
│ → Generates contracts/                      │
│ → Generates quickstart.md                   │
│                                             │
└─────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────┐
│ 4. Generate tasks with /sdd.tasks           │
├─────────────────────────────────────────────┤
│                                             │
│ /sdd.tasks                                  │
│                                             │
│ → Generates tasks.md                        │
│ → Phase 1: Setup (5 tasks)                  │
│ → Phase 2: Foundational (8 tasks)           │
│ → Phase 3: User Story 1 (12 tasks)          │
│ → Phase 4: User Story 2 (10 tasks)          │
│ → Phase 5: Polish (6 tasks)                 │
│                                             │
└─────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────┐
│ 5. Implement with /sdd.implement            │
├─────────────────────────────────────────────┤
│                                             │
│ /sdd.implement 1                            │
│ → Completes Phase 1 (Setup)                 │
│ → "Continue to phase 2?"                    │
│                                             │
│ /sdd.implement 2                            │
│ → Completes Phase 2 (Foundational)          │
│ → "Continue to phase 3?"                    │
│                                             │
│ /sdd.implement 3                            │
│ → Completes Phase 3 (User Story 1)          │
│ → Feature is now MVP-ready!                 │
│                                             │
└─────────────────────────────────────────────┘
```

---

### Checking Progress Mid-Project

Use `/sdd.status` anytime to see where you are:

```
/sdd.status
```

Output shows:
- Current branch and spec directory
- Which documents exist
- Task completion by phase
- Checklist status
- Suggested next command

---

### Multi-Developer Collaboration

SDD enables parallel work through user story isolation:

**Setup Phase (together)**:
```
All developers:
  1. Complete Phase 1: Setup
  2. Complete Phase 2: Foundational
```

**User Story Phases (parallel)**:
```
Developer A: /sdd.implement 3  → User Story 1
Developer B: /sdd.implement 4  → User Story 2
Developer C: /sdd.implement 5  → User Story 3
```

Each user story:
- Has its own tasks
- Can be tested independently
- Produces a working increment
- Integrates without blocking others

---

## 8. Best Practices

### Specification Best Practices

**DO**:
- Focus on WHAT users need, not HOW to implement
- Write for non-technical stakeholders
- Make each user story independently testable
- Include measurable success criteria
- Document assumptions explicitly

**DON'T**:
- Include technology choices in spec.md
- Write implementation details
- Create dependent user stories
- Use vague terms like "fast" or "user-friendly" without metrics

---

### User Story Best Practices

**Independence**: Each story should be:
- Developable independently
- Testable independently
- Deployable independently
- Demonstrable independently

**Priority Order**: Stories should be prioritized so that:
- P1 alone delivers an MVP
- Each subsequent story adds value
- Lower priority stories don't block higher ones

---

### Task Best Practices

**Format**: Always include:
```
- [ ] T001 [P] [US1] Exact description with /path/to/file.ext
```

**Parallelization**: Mark tasks as [P] when they:
- Work on different files
- Have no dependencies on incomplete tasks
- Don't conflict with other parallel tasks

**Granularity**: Tasks should be:
- Completable in one sitting
- Specific enough for any developer
- Verifiable (can confirm completion)

---

### Implementation Best Practices

**Phase Discipline**:
1. Complete phases in order
2. Don't skip foundational work
3. Pause between phases to verify
4. Mark tasks complete as you go

**MVP First**:
1. Complete Setup + Foundational
2. Complete User Story 1 (P1)
3. Stop and validate—you have an MVP
4. Continue with additional stories

**Error Recovery**:
- If a task fails, fix before proceeding
- If blocked, document in tasks.md
- Use `/sdd.status` to reassess

---

### Constitution Best Practices

**Keep it**:
- Specific (measurable targets)
- Enforceable (checkable in CI/CD)
- Current (update as project evolves)

**Include**:
- Code style requirements
- Test coverage minimums
- Performance targets
- Accessibility standards
- Security requirements

**Review**:
- Before each `/plan` run
- After major project changes
- Quarterly for alignment

---

## 9. Design Integration

When a feature has a **design surface** — a user-facing UI/UX surface, or a REST/GraphQL API — the SDD commands automatically consult a set of skills as lightweight lenses, *if* those skills are installed. Features with neither surface (internal logic, data pipelines, CLI, bug fixes) are unaffected: the commands detect the absence of a relevant surface and skip the lens silently.

### How activation works

The lens is **auto-detected**, not flag-driven. A command applies a given lens only when BOTH are true:

1. The feature has the matching surface — UI/UX for the design skills, a REST/GraphQL API for the API skill, AND
2. The relevant skill is available in the skill list.

If either condition fails, the command proceeds exactly as documented in the rest of this guide.

### Which skill informs which phase

| Command | Skill | What it informs | Altitude guardrail |
|---------|-------|-----------------|--------------------|
| `/sdd.specify` | `product-designer` | User scenarios, user journey, UX success criteria (task completion, time on task, error rate) | Stays tech-agnostic — no design tokens, colors, or type scales in the spec |
| `/sdd.clarify` | `product-designer` | The *Interaction & UX Flow* branch of the ambiguity scan | Keeps the 5-question limit |
| `/sdd.plan` | `product-designer` | Component structure, interaction states, accessibility — woven into existing artifacts | No new files; concrete UI decisions allowed at this altitude |
| `/sdd.plan` | `api-design-principles` | Resource modeling & naming, HTTP/GraphQL semantics, versioning, pagination, error format — shaping the `contracts/` artifacts | Keep the contract decoupled from the database schema |
| `/sdd.tasks` | `product-designer` | Component breakdown, states, accessibility acceptance criteria | Tasks keep the strict checklist format |
| `/sdd.implement` | `frontend-design` | Visual craft: palette, typography, layout, avoiding a templated look | Follows plan.md's design decisions rather than overriding them |
| `/sdd.implement` | `api-design-principles` | Correctness of status codes, error format, pagination, HTTP semantics when building endpoints/resolvers | Follows the contract in plan.md / contracts/ rather than redesigning it |

### Design decisions flow down like everything else

Design context enters at the right altitude and travels the same `idea → spec → plan → tasks → implement` chain as everything else: journeys and UX criteria belong in the spec; concrete component/state/accessibility decisions and the API contract are designed in plan (and tasks); and visual craft plus API correctness happen at implementation. The spec stays technology-agnostic — design tokens, component anatomy, and API endpoints all live in plan/tasks, never in `spec.md`.

### The skills

These skills live in `.claude/skills/`:

- `product-designer` — UX/UI, design systems, user journeys, usability
- `frontend-design` — distinctive visual design and front-end craft
- `api-design-principles` — REST/GraphQL API design: resources, versioning, pagination, error formats

They are optional. If they aren't installed, SDD works exactly as documented above.

---

## Quick Reference

### Command Summary

| Command | Creates | Depends On |
|---------|---------|------------|
| `/sdd.specify <desc>` | spec.md, branch | Nothing |
| `/sdd.clarify` | Updated spec.md | spec.md |
| `/sdd.plan` | plan.md, research.md, data-model.md, contracts/, quickstart.md | spec.md |
| `/sdd.tasks` | tasks.md | plan.md, spec.md |
| `/sdd.implement [N]` | Code, updated tasks.md | tasks.md |
| `/sdd.status` | Status report | Nothing |

### Workflow Cheat Sheet

```
New Feature:
  /sdd.specify "description" → /sdd.plan → /sdd.tasks → /sdd.implement

Check Progress:
  /sdd.status

Unclear Requirements:
  /sdd.clarify [focus area]

Resume Work:
  /sdd.status → /sdd.implement [current phase]
```

---

*This guide documents SDD v1.0. For updates, see the `.sdd/` directory in your project.*
