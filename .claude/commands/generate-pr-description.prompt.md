---
name: "Generate PR Description"
description: "Generate an English pull request title and description from changes against develop"
argument-hint: "Optional context or requirements for the pull request"
agent: "agent"
---

Generate a concise pull request title and description in English for the current branch.

First, inspect the branch changes using:

```sh
git diff --find-renames --find-copies develop...HEAD
```

Use `develop` as the fixed base branch. Do not use `main` or infer a different base branch.

Incorporate the following optional context when provided:

${input:context:Optional context or requirements}

Return only the following, written entirely in English — wrapped in a fenced Markdown code block so the user can copy and paste it directly:

````
```md
# <Short PR title>

## What

<One sentence describing what this PR does.>

## Why

<Brief explanation of why the change is needed.>

## Changes

- <Specific change>
```
````

Base every statement on the diff. Mention renamed or deleted files when applicable. Do not claim tests were run unless the provided context explicitly confirms it.
