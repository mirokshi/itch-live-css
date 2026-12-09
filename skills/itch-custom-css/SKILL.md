---
name: itch-custom-css
description: Write, fix or review custom CSS (and the bio or description HTML it styles) for itch.io profile, project/game, devlog and jam pages. Use whenever someone asks for itch.io CSS, an itch theme, a styled itch profile or game page, or why their itch CSS doesn't apply. Loads the itch-live-css knowledge base and checks the CSS against its 24 rules.
---

# itch.io custom CSS

itch.io serves your Custom CSS page-wide with no scoping, sanitizes the page HTML, caps profile CSS at 5,120 bytes and never loads `@import` on jams. The itch-live-css knowledge base records what is safe, each claim with its evidence. Work from it, not from memory.

## Load the knowledge

Use the first that works:

1. **MCP**: if the `itch-live-css` server's tools are available, call `get_rules`, then `page_map` with the page type. If it isn't connected, it can be added as a remote MCP server: `https://itch-live-css-web.vercel.app/api/mcp`.
2. **This repo checked out**: read `knowledge/itch-custom-css.md` (§0 rules, §3 page anatomy). Open `knowledge/sections/*.md` only for detail.
3. **Web**: fetch `https://raw.githubusercontent.com/mirokshi/itch-live-css/main/knowledge/itch-custom-css.md`.

## Steps

1. Ask which page the CSS is for (profile, project, devlog or jam) and whether the account has CSS access (R1; staff grant it by hand). If it has none, offer the theme editor plus description HTML.
2. Write CSS that follows §0:
   - every selector starts with `#wrapper` (R2);
   - variables go on `#wrapper` or below, never `:root` (R3);
   - no `background` shorthand on `#wrapper` (R4);
   - never hide or relabel itch's UI (R5);
   - `@keyframes` names start with `custom-` (R16);
   - B1 goes with any motion (R17), B2 for focus (R19).
3. Any HTML for the bio or description uses only classes that start with `custom-`, and no `id`, `data-*`, `aria-*` or `role` (R11).
4. Validate with `validate_css` (or `node engine/bin/cli.js validate <file> <page>` in the repo). Fix every error and explain the warnings you keep.
5. Report the size: `measure_css`. A profile over 5,120 bytes needs the service's `@import` link (`save_config`) or a split through a `data:` `@import`.
6. Give the final CSS minified to paste, and remind the user to check the page logged out, at 320/375 px (R24). Visitors see a save after about 2.5 minutes.

Repeat the knowledge base's confidence tags when a claim matters, and say when something is only inferred.
