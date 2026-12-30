---
title: "[Feature name]"
status: draft   # draft | approved. The agent team only starts from an approved PRD.
owner: "[Name]"
created: "[YYYY-MM-DD]"
---

# [Feature name]

<!--
How to write this PRD
- Describe WHAT and WHY. Leave HOW (stack, files, APIs, data model) to the implementation plan.
- Every acceptance criterion must be observable from outside the code: in the UI, an API response or stored data.
- Give each story and criterion a stable ID (US-1, AC-1.1, NFR-1). The plan, the tests and QA refer to these IDs.
  Don't renumber after approval; add new IDs instead.
- Don't guess silently. If something is unknown, add it to Open questions. A PRD with open questions can't be approved.
- Before approving, check it against the Definition of Ready.
-->

## Summary

[Two or three sentences: what we are building and why it matters now.]

Success signal: [How we'll know it worked once it's live.]

## Problem and context

[Current situation, who is affected and how we know. Link related feedback, issues or previous PRDs.]

## Scope

### In scope

- [Capability included in this PRD]

### Out of scope

- [Capability explicitly excluded] — [reason, or where it will be handled]

## User stories and acceptance criteria

<!-- Priority: Must = the feature is useless without it. Should = important, can ship later. Could = nice to have. -->

### US-1: [Short title] (Priority: Must)

As a [type of user], I want [capability] so that [benefit].

- **AC-1.1**: Given [initial state], when [action], then [observable result].
- **AC-1.2**: Given [initial state], when [the action fails or the input is invalid], then [observable result].

### US-2: [Short title] (Priority: Should)

As a [type of user], I want [capability] so that [benefit].

- **AC-2.1**: Given [initial state], when [action], then [observable result].

## Edge cases

<!-- Situations that cut across stories. Give each one an expected behavior; if it must be tested, also add it as an AC. -->

- [Situation] → [expected behavior]

## Non-functional requirements

<!-- Only the ones that matter for this feature, each measurable or verifiable. Write "None" if there are none. -->

- **NFR-1**: [Performance, accessibility, privacy, security or compatibility requirement]

## UX notes and references

<!-- Optional. Mockups, POCs, screenshots, copy, and the expected empty, loading and error states. -->

- [Link or note]

## Assumptions and dependencies

- [Assumption taken where the request was silent]
- [External service, data or feature this depends on]

## Open questions

<!-- Must say "None" before setting status: approved. -->

- [Question]
