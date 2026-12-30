## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

<!-- Agent team: Part 1 of the repo contract (DOCS/REPO-CONTRACT.md). Fill in the [placeholders] for this project. -->

## Commands

All commands are non-interactive (no prompts, no watch mode, never open a browser or a report) and exit non-zero on failure.

| Command | Does |
|---|---|
| `npm ci` | Installs dependencies. Worktrees created by Claude Code also get `.env.local` (see `.worktreeinclude`). |
| `npm run dev` | Runs the app on `$PORT` (default 3000) against the real services in `.env.local`. Only QA starts it. |
| `npm run build` | Production build. |
| `npm run lint` | ESLint on the whole repo. |
| `npm run typecheck` | TypeScript check without emitting files. |
| `npm test -- <path>` | Unit and integration tests, single run. The path is optional and narrows the run. |
| `npm run coverage` | Tests with coverage. Fails below 80%. |
| `npm run verify` | The full gate: lint, typecheck, coverage and build. Prints one line per step, the first errors of a failed step and the path to its full log in `.logs/`. |

## Testing rules

- Tests never reach real services or the network: [services] are mocked ([how]), and a request that isn't mocked fails the test. Tests never load `.env.local`.
- A test that checks a PRD acceptance criterion starts its title with the AC ID: `test('AC-1.2: rejects an invalid URL', …)`.
- Find UI elements by role, label or text. Use `data-testid` only when the element has no accessible name.
- A flaky test is a bug: fix it, or skip it with a reason. Never hide it with retries.
- Never lower a coverage threshold, or skip or delete a test, to make a check pass. That needs human approval.

## Real environment

- `.env.local` points to the real services and data. Agents never read it or print its values.
- Only QA runs the app, and only through the UI, logged in as the QA user. Nobody runs one-off scripts against real services.

## Docs

- [Project docs worth knowing, and when to read each.]

## Project map

<!-- 10–20 lines per project. -->
- What the app does: […]
- Main folders: […]
- Key routes: […]
- External services and how tests mock them: […]
- QA: where its credentials are and what it must not touch: […]
- Gotchas: […]
