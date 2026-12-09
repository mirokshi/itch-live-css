// Parts of the knowledge base's main file (knowledge/itch-custom-css.md) the server hands out: §0's
// rules and copy-exact blocks, §3's page anatomy per page type, and each rule's headline.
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
export const RULES_TEXT = section(0);

// rule id → its headline: "R7" → "Budget the size and report it."
export const RULE_TITLES = Object.fromEntries(
  [...RULES_TEXT.matchAll(/^(\d+)\. \*\*(.+?)\*\*/gm)].map((m) => [`R${m[1]}`, m[2].replaceAll('`', '')]),
);

// §3 split at its bold paragraph labels ("**Profile** …"); each page type gets the parts that apply
const anatomy = section(3);
const parts = anatomy.split(/\n(?=\*\*)/);
const part = (label) => parts.filter((p) => p.startsWith(`**${label}`)).join('\n\n');
const PAGE_PARTS = {
  profile: ['Every page', 'Profile', 'Breakpoints'],
  project: ['Every page', 'Project', 'Devlog and comments', 'Breakpoints'],
  devlog: ['Every page', 'Devlog and comments', 'Project', 'Breakpoints'],
  jam: ['Every page', 'Jam overview', 'Breakpoints'],
};
export const pageMap = (page) =>
  PAGE_PARTS[page] ? [parts[0], ...PAGE_PARTS[page].map(part)].filter(Boolean).join('\n\n') : '';
