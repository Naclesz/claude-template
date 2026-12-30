// Shared helpers for the agent team scripts (dor-check, plan-lint, ac-coverage).
// Plain Node 20 or later, no dependencies. Lives in .claude/team/scripts/ next to them.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const MAX_LINES_PER_CHECK = 5;

/** Reads a text file with Unix line endings. */
export function readText(path) {
  return readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');
}

/** Reads a JSON file, or returns null if it is missing or invalid. */
export function readJson(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** Ends the script when it cannot run at all (exit 2), as opposed to a check that fails (exit 1). */
export function fatal(message) {
  console.error(`ERROR: ${message}`);
  process.exit(2);
}

/** HTML comments become blank space, so line numbers stay the same. */
export function stripComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ''));
}

/** The front matter becomes blank lines, so line numbers stay the same. */
export function blankFrontMatter(text) {
  const m = text.match(/^---\n[\s\S]*?\n---[ \t]*(?=\n|$)/);
  return m ? m[0].replace(/[^\n]/g, '') + text.slice(m[0].length) : text;
}

/** Code (fenced blocks and inline spans) becomes spaces, so text checks skip it. */
export function maskCode(text) {
  let fence = null;
  return text
    .split('\n')
    .map((line) => {
      const f = line.match(/^ {0,3}(`{3,}|~{3,})/);
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
        return ' '.repeat(line.length);
      }
      if (f) {
        fence = f[1];
        return ' '.repeat(line.length);
      }
      return line.replace(/(`+)[\s\S]*?\1/g, (m) => ' '.repeat(m.length));
    })
    .join('\n');
}

/** Front matter as a flat key → string map, or null if there is none. */
export function frontMatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_][\w-]*):[ \t]*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    const q = v.match(/^"((?:[^"\\]|\\.)*)"|^'((?:[^']|'')*)'/);
    v = q ? (q[1] ?? q[2]) : v.replace(/\s+#.*$/, '').trim();
    data[kv[1]] = v;
  }
  return data;
}

/**
 * Headings with the lines that belong to them: up to the next heading of the same or a higher level.
 * Pass text with code masked, so a `#` inside a code block is not a heading.
 * Each block: { level, title, line, end, body: [{ n, text }] } with 1-based line numbers.
 */
export function blocks(text) {
  const lines = text.split('\n');
  const hs = [];
  lines.forEach((line, i) => {
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (m) hs.push({ level: m[1].length, title: m[2], line: i + 1 });
  });
  return hs.map((h, k) => {
    let end = lines.length;
    for (let j = k + 1; j < hs.length; j++) {
      if (hs[j].level <= h.level) {
        end = hs[j].line - 1;
        break;
      }
    }
    const body = [];
    for (let n = h.line + 1; n <= end; n++) body.push({ n, text: lines[n - 1] });
    return { ...h, end, body };
  });
}

/** Blocks of a given level whose heading sits inside the parent block. */
export function children(all, parent, level) {
  return all.filter((b) => b.level === level && b.line > parent.line && b.line <= parent.end);
}

/** True when the lines hold something other than headings and blank space. */
export function hasContent(lines) {
  return lines.some(({ text }) => text.trim() !== '' && !/^#{1,6}\s/.test(text));
}

/** Template placeholders left in the text: [something] that is not a link, a checkbox or the [P] mark. */
export function placeholders(maskedText) {
  const out = [];
  maskedText.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/\[([^\]\n]*)\](?![(\[:])/g)) {
      const inner = m[1].trim();
      if (inner === '' || /^(x|X|P)$/.test(inner)) continue;
      if (m.index > 0 && line[m.index - 1] === ']') continue; // second half of [text][ref]
      out.push({ line: i + 1, text: m[0] });
    }
  });
  return out;
}

/** Stories, acceptance criteria and NFRs of a PRD, with their line numbers. */
export function parsePrd(text) {
  const masked = maskCode(stripComments(blankFrontMatter(text)));
  const stories = [];
  const acs = [];
  const nfrs = [];
  let story = null;
  masked.split('\n').forEach((line, i) => {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const us = h[2].match(/^(US-\d+)\b/);
      if (h[1].length === 3 && us) {
        story = { id: us[1], title: h[2].trim(), line: i + 1, acs: [] };
        stories.push(story);
      } else if (h[1].length <= 3) {
        story = null;
      }
      return;
    }
    const ac = line.match(/^\s*[-*]\s+\*\*(AC-\d+\.\d+):?\*\*:?\s*(.*)$/);
    if (ac) {
      const a = { id: ac[1], text: ac[2], line: i + 1, story: story ? story.id : null };
      acs.push(a);
      if (story) story.acs.push(a);
    }
    const nfr = line.match(/^\s*[-*]\s+\*\*(NFR-\d+):?\*\*/);
    if (nfr) nfrs.push({ id: nfr[1], line: i + 1 });
  });
  return { stories, acs, nfrs, masked };
}

/** IDs of one kind in a string, in order and without repeats. */
export function ids(re, s) {
  return [...new Set(s.match(re) || [])];
}
export const RE = {
  ac: /\bAC-\d+\.\d+\b/g,
  us: /\bUS-\d+\b/g,
  nfr: /\bNFR-\d+\b/g,
  task: /\bT\d+\b/g,
  contract: /\bCT-\d+\b/g,
  decision: /\bD\d+\b/g,
};

/** The QA-only ACs of a plan: [{ id, reason, line }]. Empty if the plan or the section is missing. */
export function qaOnlyAcs(planText) {
  const clean = stripComments(planText);
  const sec = blocks(maskCode(clean)).find((b) => b.level === 2 && /^QA-only ACs$/i.test(b.title));
  if (!sec) return [];
  const lines = clean.split('\n');
  const out = [];
  for (const { n } of sec.body) {
    const text = lines[n - 1];
    for (const id of ids(RE.ac, text)) {
      const reason = text
        .replace(RE.ac, '')
        .replace(/^[\s*\-·:—–,]+/, '')
        .trim();
      out.push({ id, reason, line: n });
    }
  }
  return out;
}

/** `[bytes]:[first 16 hex chars of the sha256]` of a buffer: the value stored in plan_sha. */
export function planSha(buf) {
  return `${buf.length}:${createHash('sha256').update(buf).digest('hex').slice(0, 16)}`;
}

/**
 * Prints PASS, or one FAIL line per failure (at most MAX_LINES_PER_CHECK per check) and a last
 * FAILED line with the sorted check names, which is the fingerprint the Lead compares.
 * Returns the exit code: 0 or 1.
 */
export function report(failures, passLine = 'PASS') {
  if (!failures.length) {
    console.log(passLine);
    return 0;
  }
  const shown = {};
  const hidden = {};
  for (const f of failures) {
    shown[f.check] = (shown[f.check] || 0) + 1;
    if (shown[f.check] <= MAX_LINES_PER_CHECK) console.log(`FAIL ${f.check}: ${f.msg}`);
    else hidden[f.check] = (hidden[f.check] || 0) + 1;
  }
  for (const [check, n] of Object.entries(hidden)) console.log(`FAIL ${check}: … and ${n} more like these.`);
  console.log(`FAILED: ${[...new Set(failures.map((f) => f.check))].sort().join(', ')}`);
  return 1;
}
