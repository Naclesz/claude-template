---
name: adr-writer
description: 'Writes concise Architecture Decision Records (ADR) that record an already-agreed technical decision in the repository. Use when asked to write, create or redactar an ADR, architecture decision record, registro de decisión de arquitectura, or to document a decision after an RFC has been agreed. Fixed sections: Context, Decision, Consequences, Alternatives considered, Notes.'
argument-hint: 'Decision to record (e.g. "session inactivity timer in a new package")'
---

# ADR Writer

Records a decision that has **already been taken** so that anyone can later
understand why it was made. It is the repository-level outcome of an agreed RFC.
It is short, factual and written in the affirmative voice.

## When to Use

- The user asks for an ADR or a decision record.
- An RFC has been agreed and the decision must be stored in the repository.

Do not use it for proposals still under discussion (use the `rfc-writer` skill)
or for implementation plans.

## Procedure

1. **Gather the decision.** Use the conversation, the agreed RFC and the code.
   The decision must be settled. If something is still open, do not invent an
   answer: ask the user or record it in Notes as a pending validation.
2. **Ask only for what you cannot know:** Decision Makers, Status, and Related
   links (RFC, issues, PRs). Never invent names.
3. **Find the ADR folder and numbering.** Use `docs/adr/` unless the repository
   uses another folder. List existing ADRs and take the next number, padded to
   four digits (`0001`, `0002`, ...). Skip `0000-template.md` if present. If the
   repository has a template, follow it. Otherwise use the
   [template](./assets/adr-template.md).
4. **Verify the facts.** Context and Consequences must be backed by code, config
   or docs you read. Flag anything unverified in Notes.
5. **Write the ADR** with the rules below.
6. **Create the file** at `docs/adr/NNNN-kebab-case-title.md` and give the user
   a short summary: path, status, and anything left as pending validation.

## Writing Rules

- **Language:** English, like the existing ADRs, unless the repository's ADRs use
  another language.
- **Title:** `# ADR-NNNN: <short decision in imperative or noun form>`.
- **Header:** `Status`, `Date` (ISO `YYYY-MM-DD`), `Decision Makers`, and
  optional `Consulted` and `Related`.
- **Status:** `Proposed`, `Accepted`, `Rejected`, `Obsolete` or
  `Replaced by ADR-XXXX`. Use `Accepted` only if the user confirms it.
- **Context:** neutral, fact-based. Why a decision was needed: constraints,
  existing state, what happens if nothing is done. A reader with no background
  must understand it. No solution here.
- **Decision:** active and affirmative ("We will ..."). Specific: names of
  packages, APIs, props, events. State what changes and what does not.
- **Consequences:** an honest list of results, including costs, couplings and
  constraints. Not only benefits.
- **Alternatives considered:** one `###` subsection per alternative, with the
  reason it was not chosen. If none were considered, say so explicitly.
- **Notes:** optional. Compatibility constraints, examples (for instance a JSON
  snippet), links and assumptions pending validation.
- Keep it short, about one page. No implementation steps, file lists, tests or
  timelines; those belong in a plan.
- An ADR is a record. Do not rewrite an accepted one. If the decision changes,
  create a new ADR and mark the old one `Replaced by ADR-XXXX`.

## Quality Checklist

- [ ] Number is the next free one and the file name matches the title.
- [ ] Status and Decision Makers were confirmed by the user, not invented.
- [ ] Context explains the why without needing the original conversation.
- [ ] Decision is specific and in the affirmative voice.
- [ ] Consequences include negatives and constraints.
- [ ] Each alternative states why it was rejected.
- [ ] Nothing still undecided is presented as decided.

## Output

- Create the file in the repository under `docs/adr/`. Unlike an RFC, the ADR
  does live in the repo.
- Do not commit unless the user asks.
