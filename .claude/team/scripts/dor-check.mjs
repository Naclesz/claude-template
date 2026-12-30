#!/usr/bin/env node
// dor-check: the structural part of the Definition of Ready for one PRD (TEAM.md §5.1 and §11).
// The content part needs judgment, and the Lead checks it against definition-of-ready.md.
//
// Usage: node .claude/team/scripts/dor-check.mjs <run folder>/prd.md
// Output: "PASS · N stories, M ACs", or one FAIL line per problem, each with its fix, and a last
// FAILED line with the failing checks. Exit 0 on pass, 1 on failure, 2 if it can't run.
import { existsSync } from 'node:fs';
import {
  readText, fatal, stripComments, blankFrontMatter, maskCode, frontMatter, blocks, children,
  hasContent, placeholders, parsePrd, report,
} from './lib.mjs';

const path = process.argv[2];
if (!path) fatal('usage: node dor-check.mjs <path to prd.md>');
if (!existsSync(path)) fatal(`file not found: ${path}`);

const raw = readText(path);
const fails = [];
const add = (check, msg) => fails.push({ check, msg });

// Front matter: title, owner, created and status: approved.
const fm = frontMatter(raw);
if (!fm) {
  add('front-matter', 'no front matter. Start the file with the --- block of the PRD template.');
} else {
  for (const key of ['title', 'owner', 'created']) {
    if (!fm[key] || /^\[.*\]$/.test(fm[key])) add('front-matter', `"${key}" is missing or still a placeholder. Fill it in.`);
  }
  if (fm.created && !/^\[/.test(fm.created) && !/^\d{4}-\d{2}-\d{2}$/.test(fm.created)) {
    add('front-matter', `"created" is "${fm.created}". Write it as YYYY-MM-DD.`);
  }
  if (fm.status !== 'approved') {
    add('front-matter', `status is "${fm.status ?? ''}". Set status: approved once the PRD meets the Definition of Ready.`);
  }
}

// Sections, present and filled in.
const text = maskCode(stripComments(blankFrontMatter(raw)));
const all = blocks(text);
const h2 = all.filter((b) => b.level === 2);
const section = (name) => h2.find((b) => b.title.toLowerCase().startsWith(name.toLowerCase()));
const REQUIRED = ['Summary', 'Problem and context', 'Scope', 'User stories', 'Non-functional requirements', 'Open questions'];
for (const name of REQUIRED) {
  const b = section(name);
  if (!b) add('sections', `no "## ${name}" section. Add it from the PRD template.`);
  else if (!hasContent(b.body)) add('sections', `"## ${b.title}" is empty. Fill it in, or write None where the template allows it.`);
}
const scope = section('Scope');
if (scope) {
  for (const name of ['In scope', 'Out of scope']) {
    const sub = children(all, scope, 3).find((b) => b.title.toLowerCase() === name.toLowerCase());
    if (!sub) add('sections', `"## Scope" has no "### ${name}". Add it from the PRD template.`);
    else if (!hasContent(sub.body)) add('sections', `"### ${name}" is empty. Fill it in.`);
  }
}

// User stories: ID, priority and at least one criterion. Criteria: unique ID and Given / when / then.
const prd = parsePrd(raw);
const stories = section('User stories');
if (stories) {
  const subs = children(all, stories, 3);
  if (!subs.length) add('stories', 'no user story. Add one "### US-1: …" heading per story.');
  const seen = new Set();
  for (const s of subs) {
    const id = s.title.match(/^(US-\d+)\b/);
    if (!id) {
      add('stories', `line ${s.line}: "### ${s.title}" has no ID. Start the heading with US-n.`);
      continue;
    }
    if (seen.has(id[1])) add('stories', `${id[1]} is used by two stories. Give each story its own ID.`);
    seen.add(id[1]);
    if (!/\(Priority:\s*(Must|Should|Could)\)/i.test(s.title)) {
      add('stories', `${id[1]} has no priority. End its heading with (Priority: Must), (Priority: Should) or (Priority: Could).`);
    }
    if (!prd.acs.some((a) => a.line > s.line && a.line <= s.end)) {
      add('stories', `${id[1]} has no acceptance criterion. Add at least one "- **AC-n.m**: Given …, when …, then …".`);
    }
    for (const { n, text: line } of s.body) {
      if (/^\s*[-*]\s+\*\*AC/.test(line) && !/^\s*[-*]\s+\*\*AC-\d+\.\d+:?\*\*/.test(line)) {
        add('acs', `line ${n}: the criterion ID is malformed. Write it as **AC-n.m**.`);
      } else if (/^\s*[-*]\s+(\*\*)?given\b/i.test(line)) {
        add('acs', `line ${n}: a criterion without ID. Start it with **AC-n.m**:.`);
      }
    }
  }
}
const acSeen = new Set();
for (const a of prd.acs) {
  if (acSeen.has(a.id)) add('acs', `${a.id} is used twice (line ${a.line}). Give each criterion its own ID.`);
  acSeen.add(a.id);
  if (!/\bgiven\b[\s\S]*\bwhen\b[\s\S]*\bthen\b/i.test(a.text)) {
    add('acs', `${a.id} doesn't follow Given / when / then. Rewrite it as "Given …, when …, then …".`);
  }
}

// Open questions says None.
const open = section('Open questions');
if (open) {
  const lines = open.body.map(({ text: t }) => t.trim()).filter((t) => t && !/^#{1,6}\s/.test(t));
  if (!(lines.length === 1 && /^([-*]\s*)?none\.?$/i.test(lines[0]))) {
    add('open-questions', '"## Open questions" must say only "None". Answer each question in the PRD, then write None.');
  }
}

// Template placeholders left anywhere in the PRD.
for (const p of placeholders(text)) {
  add('placeholder', `line ${p.line}: template placeholder ${p.text}. Fill it in or delete the line; put literal brackets in \`code\`.`);
}

const s = prd.stories.length;
const n = prd.acs.length;
process.exit(report(fails, `PASS · ${s} ${s === 1 ? 'story' : 'stories'}, ${n} ${n === 1 ? 'AC' : 'ACs'}`));
