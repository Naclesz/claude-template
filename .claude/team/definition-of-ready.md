# Definition of Ready (PRD)

A PRD is ready for the agent team when every item below holds. The Lead checks it during Intake. If any item fails, the run stops before planning and reports what is missing.

## Structure (can be checked automatically)

- [ ] The front matter has title, owner, created and `status: approved`.
- [ ] Summary, Problem and context, Scope (in and out), User stories, Non-functional requirements and Open questions are present and filled in.
- [ ] Every user story has an ID (US-n), a priority and at least one acceptance criterion.
- [ ] Every acceptance criterion has a unique ID (AC-n.m) and follows Given / when / then.
- [ ] Open questions says "None".

## Content (needs judgment)

- [ ] Each acceptance criterion describes a result that can be observed and tested. Vague words such as "fast" or "intuitive" come with a measure.
- [ ] Error and empty states that matter have an expected behavior.
- [ ] Out of scope makes clear what the team must not build.
- [ ] There are no implementation decisions (stack, libraries, files, data model). Those belong in the implementation plan.
- [ ] Each non-functional requirement is measurable or verifiable.
- [ ] The size fits one run: up to 3 user stories and about 12 acceptance criteria. Bigger PRDs are split.
