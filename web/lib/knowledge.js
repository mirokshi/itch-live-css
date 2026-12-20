// Each rule's headline, from §0 of the knowledge base's main file (knowledge/itch-custom-css.md).
// shortcut: read at start-up; if the file isn't deployed, everything here is empty and the callers
// carry on without it.

import { readFileSync } from 'node:fs';

let md = '';
try {
  md = readFileSync(new URL('../../knowledge/itch-custom-css.md', import.meta.url), 'utf8').replace(/\r/g, '');
} catch {}

// "## 3." → the section's text, up to the next "## " heading
const section = (n) => {
  const start = md.indexOf(`\n## ${n}.`);
  if (start < 0) return '';
  const end = md.indexOf('\n## ', start + 4);
  return md.slice(start + 1, end < 0 ? undefined : end).trim();
};

// §0: the 24 rules and the copy-exact blocks B1–B4
const RULES_TEXT = section(0);

// rule id → its headline: "R7" → "Budget the size and report it."
export const RULE_TITLES = Object.fromEntries(
  [...RULES_TEXT.matchAll(/^(\d+)\. \*\*(.+?)\*\*/gm)].map((m) => [`R${m[1]}`, m[2].replaceAll('`', '')]),
);
