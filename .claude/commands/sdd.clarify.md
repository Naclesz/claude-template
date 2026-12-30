---
description: Identify underspecified areas in the current feature spec by asking up to 5 highly targeted clarification questions and encoding answers back into the spec.
handoffs:
  - label: Build Technical Plan
    agent: sdd.plan
    prompt: Create a plan for the spec
---

## User Input

```text
$ARGUMENTS
```

You **MUST** consider the user input before proceeding (if not empty).

## Outline

Goal: Detect and reduce ambiguity or missing decision points in the active feature specification and record the clarifications directly in the spec file.

Note: This clarification workflow is expected to run (and be completed) BEFORE invoking `/sdd.plan`. If the user explicitly states they are skipping clarification (e.g., exploratory spike), you may proceed, but must warn that downstream rework risk increases.

## Execution Steps

1. **Setup**: Detect current feature context:

   ```bash
   BRANCH=$(git branch --show-current)
   SPEC_DIR="specs/$BRANCH"
   FEATURE_SPEC="$SPEC_DIR/spec.md"
   ```

   - If not on a feature branch, ERROR: "Not on a feature branch. Run /sdd.specify first."
   - If spec.md doesn't exist, ERROR: "No spec.md found. Run /sdd.specify first."

2. **Load the current spec file**. Perform a structured ambiguity & coverage scan using this taxonomy. For each category, mark status: Clear / Partial / Missing. Produce an internal coverage map used for prioritization.

   **Taxonomy Categories**:

   - **Functional Scope & Behavior**:
     - Core user goals & success criteria
     - Explicit out-of-scope declarations
     - User roles / personas differentiation

   - **Domain & Data Model**:
     - Entities, attributes, relationships
     - Identity & uniqueness rules
     - Lifecycle/state transitions
     - Data volume / scale assumptions

   - **Interaction & UX Flow**:
     - Critical user journeys / sequences
     - Error/empty/loading states
     - Accessibility or localization notes

   - **Non-Functional Quality Attributes**:
     - Performance (latency, throughput targets)
     - Scalability (horizontal/vertical, limits)
     - Reliability & availability (uptime, recovery expectations)
     - Observability (logging, metrics, tracing signals)
     - Security & privacy (authN/Z, data protection, threat assumptions)
     - Compliance / regulatory constraints (if any)

   - **Integration & External Dependencies**:
     - External services/APIs and failure modes
     - Data import/export formats
     - Protocol/versioning assumptions

   - **Edge Cases & Failure Handling**:
     - Negative scenarios
     - Rate limiting / throttling
     - Conflict resolution (e.g., concurrent edits)

   - **Constraints & Tradeoffs**:
     - Technical constraints (language, storage, hosting)
     - Explicit tradeoffs or rejected alternatives

   - **Terminology & Consistency**:
     - Canonical glossary terms
     - Avoided synonyms / deprecated terms

   - **Completion Signals**:
     - Acceptance criteria testability
     - Measurable Definition of Done style indicators

   - **Misc / Placeholders**:
     - TODO markers / unresolved decisions
     - Ambiguous adjectives ("robust", "intuitive") lacking quantification

3. **Generate prioritized clarification questions** (maximum 5):
   - Maximum of 5 total questions across the whole session
   - Each question must be answerable with EITHER:
     - A short multiple-choice selection (2-5 distinct, mutually exclusive options), OR
     - A one-word / short-phrase answer (explicitly constrain: "Answer in <=5 words")
   - Only include questions whose answers materially impact architecture, data modeling, task decomposition, test design, UX behavior, or compliance validation
   - Prioritize by (Impact * Uncertainty) heuristic

4. **Sequential questioning loop** (interactive):
   - Present EXACTLY ONE question at a time
   - For multiple-choice questions:
     - **Analyze all options** and determine the **most suitable option** based on best practices
     - Present your **recommended option prominently**: `**Recommended:** Option [X] - <reasoning>`
     - Then render all options as a Markdown table:

       | Option | Description |
       |--------|-------------|
       | A | Option A description |
       | B | Option B description |
       | C | Option C description |

     - Add: `You can reply with the option letter (e.g., "A"), accept the recommendation by saying "yes", or provide your own short answer.`

   - For short-answer style:
     - Provide your **suggested answer**: `**Suggested:** <your proposed answer> - <brief reasoning>`
     - Then output: `Format: Short answer (<=5 words). You can accept by saying "yes" or provide your own.`

   - After the user answers:
     - If "yes" or "recommended", use your stated recommendation
     - Otherwise, validate the answer
     - Record it and move to next question

   - Stop asking when:
     - All critical ambiguities resolved
     - User signals completion ("done", "good", "no more")
     - You reach 5 asked questions

5. **Integration after EACH accepted answer**:
   - Maintain in-memory representation of the spec
   - Ensure a `## Clarifications` section exists (create if missing)
   - Under it, create `### Session YYYY-MM-DD` subheading for today
   - Append: `- Q: <question> → A: <final answer>`
   - Apply clarification to the appropriate section:
     - Functional ambiguity → Update Functional Requirements
     - Data shape → Update Data Model section
     - Non-functional constraint → Add to Quality Attributes
     - Edge case → Add to Edge Cases section
     - Terminology → Normalize across spec
   - Save the spec file AFTER each integration

6. **Validation** (after each write):
   - Clarifications session contains exactly one bullet per accepted answer
   - Total asked questions <= 5
   - No contradictory statements remain
   - Markdown structure valid

7. **Write the updated spec** back to FEATURE_SPEC

8. **Report completion**:
   - Number of questions asked & answered
   - Path to updated spec
   - Sections touched
   - Coverage summary table:

     | Category | Status |
     |----------|--------|
     | Functional Scope | Resolved |
     | Data Model | Clear |
     | UX Flow | Deferred |
     | Non-Functional | Outstanding |

   - Suggested next command (usually `/sdd.plan`)

## Design Lens (conditional)

If this feature has a user-facing UI/UX surface **and** the `product-designer` skill is available in your skill list, invoke it (via the Skill tool) to enrich the **Interaction & UX Flow** branch of the ambiguity scan (critical journeys, error/empty/loading states, accessibility). Let it inform which UX ambiguities score highest on the Impact × Uncertainty heuristic. Keep the 5-question limit unchanged. If the feature has no UI surface or the skill is unavailable, skip this silently.

## Behavior Rules

- If no meaningful ambiguities found, respond: "No critical ambiguities detected." and suggest proceeding
- If spec file missing, instruct user to run `/sdd.specify` first
- Never exceed 5 total asked questions
- Respect user early termination signals ("stop", "done", "proceed")
- If quota reached with unresolved categories, flag them under "Deferred"

Context for prioritization: $ARGUMENTS
