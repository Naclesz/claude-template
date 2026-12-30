---
name: rfc-writer
description: 'Writes concise, executive RFCs (Request for Comments) to share with architecture colleagues, readable in 5 minutes. Use when asked to write, draft or redactar un RFC, request for comments, propuesta de arquitectura or design proposal, or to document a technical decision before implementation. Fixed sections: Problema a resolver, Estado actual, Propuesta de solución, Soluciones descartadas, Preguntas abiertas.'
argument-hint: 'Topic of the RFC (e.g. "session inactivity timer outside auth")'
---

# RFC Writer

Produces a short RFC (target 800-1100 words, 5 minutes of reading) with a fixed
structure. The goal is that an architect understands the problem, the proposal
and what is still undecided without needing a meeting.

## When to Use

- The user asks for an RFC, a request for comments or an architecture proposal.
- A technical decision affects several teams or repositories and needs review
  before a plan or implementation.

Do not use it for implementation plans (steps, files, tests) or for ADRs, which
record an already-agreed decision.

## Procedure

1. **Clarify scope.** Use the information already in the conversation. Ask only
   what is missing and blocks the draft: the topic, the audience, and any
   decision the user has already taken. Never invent decisions.
2. **Investigate the current state with evidence.** Read the real code, config
   and docs involved. Every statement in "Estado actual" must come from
   something you read. If you could not verify something, say so explicitly
   instead of presenting it as fact.
3. **Draft from the [template](./assets/rfc-template.md).** Keep the five
   sections, in this order and with these exact titles.
4. **Apply the writing rules** below.
5. **Check length and quality** with the checklist below.
6. **Deliver the RFC in the chat** (see Output), followed by a short note for
   the user with the points that are unverified and the open questions that
   matter most.

## Writing Rules

- **Language:** the user's language. Keep section titles exactly as in the
  template (Spanish) unless the user asks for another language.
- **Executive and concise.** Short sentences, no narrative, no history of how the
  idea evolved. One idea per bullet.
- **Problema a resolver:** 3-4 bullets of pain plus one sentence stating the
  goal. No solution here.
- **Estado actual:** facts only. Use a table when comparing several consumers,
  services or repos. Name the real files, packages and functions.
- **Propuesta de solución:** numbered, concrete, with real names (packages,
  props, events). Then a short block "Comportamiento resultante" and an explicit
  "Fuera de alcance" list for what was decided to leave out and why.
- **Soluciones descartadas:** each one as bold name + the reason it was
  rejected. Include the alternatives the reader will most likely ask about.
- **Preguntas abiertas:** only questions that are genuinely unresolved and that
  change the design. Numbered, answerable, ordered by importance. Remove a
  question as soon as the user answers it.
- Reflect every decision the user took during the conversation, including scope
  cuts.
- Do not add implementation steps, file lists, test plans or timelines. Those go
  in a plan.

## Quality Checklist

- [ ] Readable in 5 minutes (about 1000 words or fewer).
- [ ] Exactly the five sections, in order.
- [ ] Every fact in "Estado actual" is backed by something you read.
- [ ] Unverified claims are flagged in the text or in "Preguntas abiertas".
- [ ] The proposal does not contradict a decision the user stated.
- [ ] Discarded solutions explain why, not just what.
- [ ] Open questions are real, not rhetorical or already answered.

## Output

- **Do not create a file in the repository.** The RFC is shared with the team
  outside the repo. Only the ADR, written after the decision is agreed, lives in
  the repo, and it is out of scope for this skill.
- Return the full RFC as raw Markdown inside a single fenced block that starts
  with four backticks and `markdown`, and ends with four backticks, so the user
  can copy it as is. Put nothing else inside the block.
- Use the current date from the conversation context.
- Header block with `Estado: Borrador`, `Fecha` and `Alcance`.
- After the block, add at most a few lines: unverified points, the most
  important open questions, and an offer to adjust. Do not repeat the RFC.
- Only save a file if the user explicitly asks for it, and then ask where.
