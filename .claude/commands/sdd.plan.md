---
description: Execute the implementation planning workflow using the plan template to generate design artifacts.
handoffs:
  - label: Create Tasks
    agent: sdd.tasks
    prompt: Break the plan into tasks
    send: true
  - label: Clarify Requirements
    agent: sdd.clarify
    prompt: Clarify specification requirements
---

## User Input

```text
$ARGUMENTS
```

You **MUST** consider the user input before proceeding (if not empty).

## Outline

1. **Setup**: Detect current feature context:

   ```bash
   # Get current branch name
   BRANCH=$(git branch --show-current)

   # Derive spec directory from branch name
   SPEC_DIR="specs/$BRANCH"
   FEATURE_SPEC="$SPEC_DIR/spec.md"
   IMPL_PLAN="$SPEC_DIR/plan.md"
   ```

   - If not on a feature branch (branch doesn't start with a number), ERROR: "Not on a feature branch. Run /sdd.specify first."
   - If spec.md doesn't exist in the expected location, ERROR: "No spec.md found. Run /sdd.specify first."

2. **Load context**: Read the following files:
   - FEATURE_SPEC (required)
   - `.sdd/constitution.md` (required)
   - `.sdd/templates/plan-template.md` (required)

3. **Execute plan workflow**: Follow the structure in the plan template to:
   - Fill Technical Context (mark unknowns as "NEEDS CLARIFICATION")
   - Fill Constitution Check section from constitution
   - Evaluate gates (ERROR if violations unjustified)
   - Phase 0: Generate research.md (resolve all NEEDS CLARIFICATION)
   - Phase 1: Generate data-model.md, contracts/, quickstart.md
   - Re-evaluate Constitution Check post-design

4. **Stop and report**: Command ends after Phase 1 planning. Report branch, IMPL_PLAN path, and generated artifacts.

## Phases

### Phase 0: Outline & Research

1. **Extract unknowns from Technical Context** above:
   - For each NEEDS CLARIFICATION -> research task
   - For each dependency -> best practices task
   - For each integration -> patterns task

2. **Generate research tasks**:

   ```text
   For each unknown in Technical Context:
     Research: "{unknown} for {feature context}"
   For each technology choice:
     Research: "Best practices for {tech} in {domain}"
   ```

3. **Consolidate findings** in `research.md` using format:
   - Decision: [what was chosen]
   - Rationale: [why chosen]
   - Alternatives considered: [what else evaluated]

**Output**: research.md with all NEEDS CLARIFICATION resolved

### Phase 1: Design & Contracts

**Prerequisites:** `research.md` complete

1. **Extract entities from feature spec** -> `data-model.md`:
   - Entity name, fields, relationships
   - Validation rules from requirements
   - State transitions if applicable

2. **Generate API contracts** from functional requirements:
   - For each user action -> endpoint
   - Use standard REST/GraphQL patterns
   - Output OpenAPI/GraphQL schema to `/contracts/`

3. **Create quickstart.md** with:
   - Setup instructions
   - Key integration scenarios
   - Test validation steps

**Output**: data-model.md, /contracts/*, quickstart.md

## Design Lens (conditional)

If this feature has a user-facing UI/UX surface **and** the `product-designer` skill is available in your skill list, invoke it (via the Skill tool) to inform the **existing** plan artifacts — component structure, interaction states, and accessibility considerations woven into quickstart.md and the Technical Context. Concrete UI decisions (component anatomy, states) are appropriate at this altitude, but keep them proportional to the feature and inside the existing artifacts — do not add new files or run the full heavyweight design-sprint / usability-test workflow unless the spec calls for it. If the feature has no UI surface or the skill is unavailable, skip this silently.

## API Design Lens (conditional)

If this feature exposes or consumes a REST or GraphQL API **and** the `api-design-principles` skill is available in your skill list, invoke it (via the Skill tool) while generating the Phase 1 `contracts/` artifacts. Use it to make deliberate decisions about resource modeling and naming, HTTP method semantics (or schema / queries / mutations for GraphQL), versioning strategy, pagination, and a standardized error format — rather than defaulting to generic REST/GraphQL patterns. Keep the contract decoupled from the database schema. If the feature has no API surface (pure UI, CLI, internal logic) or the skill is unavailable, skip this silently.

## Key Rules

- Use absolute paths when writing files
- ERROR on gate failures or unresolved clarifications
- All generated files go into the SPEC_DIR directory
- Reference the constitution for all quality gates
- Keep Technical Context aligned with project's actual stack (from CLAUDE.md or existing code)

## File Outputs

After completion, the spec directory should contain:

```
specs/NNN-feature-name/
├── spec.md           # Input (already exists)
├── plan.md           # This file (created)
├── research.md       # Phase 0 output
├── data-model.md     # Phase 1 output
├── quickstart.md     # Phase 1 output
└── contracts/        # Phase 1 output (API specs)
```
