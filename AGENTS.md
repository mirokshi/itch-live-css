# AGENTS.md

Instructions for AI coding agents (Codex, Claude Code, Cursor, Gemini CLI, Copilot…).

## Writing CSS for an itch.io page

1. Read `knowledge/itch-custom-css.md` §0 before writing anything. It lists the 24 rules (R1–R24) and the copy-exact blocks B1–B4. Ask which page type the CSS is for (profile, project, devlog or jam) and whether the account has CSS access (R1).
2. Take selectors from §3 of the same file. Open a file in `knowledge/sections/` only when you need its detail.
3. Check every draft until it has no errors: `node engine/bin/cli.js validate <file.css> <profile|project|jam>`.

   Problems carry their rule id, so the reason and the evidence are one lookup away.
4. Report the size against the page's cap (R7): `node engine/bin/cli.js measure <file.css> <page>`.
5. Claims in the knowledge base carry `[confidence · fact-id]` tags. Repeat the tag when you rely on a claim, and never present an `inferred` or `unverified` fact as settled.

## Working on this repo

- Read `.claude/CLAUDE.md` first: layout, conventions, crawling rules and product facts.
- Tests:
  - engine: `cd engine && npm ci && npm test`
  - web: `cd web && npm ci && npm test`
  - web build: `cd web && npm run build`
- Knowledge base:
  - When a fact changes, edit the main file **and** the section that holds it, then rebuild `llms-full.txt` (command in `.claude/CLAUDE.md`).
  - Never upgrade a confidence tag without a new direct check.
  - Never store third-party CSS/HTML verbatim, and pseudonymize small creators.
- Never log in to itch.io or save anything there. Prepare the payload and the steps; the account owner runs them.
