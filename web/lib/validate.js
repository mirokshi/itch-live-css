// The checks /api/validate and the MCP server's validate_css run: the engine's validator on the user's
// CSS, as served through the link (so the profile size cap doesn't apply), plus whether each @import
// answers 2xx text/css and, with the user's HTML, what itch strips from it (R11) and whether the page
// shows exactly one h1 (R20; banner: the theme has one, html5: the project's game is HTML5).
// A devlog uses its project's CSS, so it's checked as a project; a jam's CSS is pasted inside the page,
// where @import never loads, so it's checked as pasted and its imports aren't fetched. title is the
// rule's headline in the knowledge base (§0 of knowledge/itch-custom-css.md).

import { checkHeadings, checkImports, checkMarkup, validate } from '../../engine/src/index.js';
import { PAGES } from './config.js';
import { BadRequest } from './http.js';
import { load } from './imports.js';
import { RULE_TITLES } from './knowledge.js';

// input: { css, page, html?, banner?, html5? } (untrusted); ip: the caller, for the import checks' limits
export async function problemsFor({ css, page = 'profile', html = '', banner = false, html5 = false } = {}, ip) {
  if (typeof css !== 'string' || css.length > 50000) throw new BadRequest('css: text of at most 50000 characters');
  if (typeof html !== 'string' || html.length > 50000) throw new BadRequest('html: text of at most 50000 characters');
  if (!PAGES.includes(page)) throw new BadRequest(`page must be one of ${PAGES.join(', ')}`);
  const jam = page === 'jam';
  const kind = page === 'profile' || jam ? page : 'project';
  const checked = [...validate(css, kind, { served: !jam }), ...(jam ? [] : await checkImports(css, (url) => load(url, ip)))];
  // without the user's HTML there is nothing to strip and no h1s to count
  if (html.trim()) checked.push(...checkMarkup(html), ...checkHeadings({ html, css, page, banner: banner === true, html5: html5 === true }));
  return checked.map((p) => ({ ...p, title: RULE_TITLES[p.rule] ?? '' }));
}
