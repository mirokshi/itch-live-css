// The MCP server (Model Context Protocol): lets an AI assistant (Claude, ChatGPT, Cursor, Gemini CLI…)
// read the knowledge base's rules, check CSS for itch and save a config here. JSON-RPC 2.0 messages in,
// replies out; api/mcp.js serves it over HTTP (stateless "streamable HTTP", JSON replies) and bin/mcp.js
// over stdio. No sessions, no resources or prompts: tools only.
//
// ctx: { origin, ip, save }: the web's address for links, the caller (for the @import checks' limits),
// and whether save_config is offered (stdio has no store worth saving to).

import { measure } from '../../engine/src/index.js';
import { create, paused } from '../api/configs.js';
import { exportFor } from '../src/export.js';
import { IDEA_PAGES, IDEAS, TOGGLES } from '../src/ideas.js';
import EN from '../locales/en.json' with { type: 'json' };
import { PAGES } from './config.js';
import { FONTS } from './fonts.js';
import { BadRequest } from './http.js';
import { pageMap, RULES_TEXT } from './knowledge.js';
import { problemsFor } from './validate.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const PAGE = { type: 'string', enum: PAGES, description: 'Where the CSS goes: profile, project (game page), devlog (uses its project\'s CSS) or jam' };
// effects that change on every visit, so they need the @import link (and don't work on jams)
const PER_VISIT = ['title', 'greeting', 'foil', 'badges', 'ascii'];

const CONFIG_SCHEMA = {
  type: 'object',
  required: ['accent'],
  properties: {
    page: PAGE,
    accent: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description: 'Accent colour, #rrggbb' },
    title: {
      type: 'object',
      description: 'Mixed-letter title (per visit; the bio needs the h1 save_config returns as bio)',
      properties: { text: { type: 'string', maxLength: 24 }, fonts: { type: 'array', items: { enum: Object.keys(FONTS) }, minItems: 2, maxItems: 4 } },
      required: ['text', 'fonts'],
    },
    greeting: {
      type: 'object',
      description: 'Greeting that rolls through languages (per visit)',
      properties: { first: { type: 'string', maxLength: 40 }, others: { type: 'array', items: { type: 'string', maxLength: 40 }, minItems: 1, maxItems: 20 } },
      required: ['first', 'others'],
    },
    ...Object.fromEntries(IDEAS.filter((k) => k !== 'title' && k !== 'greeting').map((k) => [k, { type: 'boolean', description: `${EN.ideas[`${k}_name`]} (pages: ${IDEA_PAGES[k].join(', ')})` }])),
    css: { type: 'string', maxLength: 50000, description: 'The user\'s own CSS, after the effects. Check it with validate_css first' },
    html5: { type: 'boolean', description: 'Project or devlog whose game runs in the browser' },
  },
};

const TOOLS = [
  {
    name: 'get_rules',
    description: 'The 24 rules an AI must never break when writing CSS for itch.io (R1–R24) and the copy-exact blocks B1–B4, with confidence tags and fact ids. Read this before writing any itch CSS.',
    inputSchema: { type: 'object', properties: {} },
    run: () => RULES_TEXT || 'The knowledge base is not deployed with this server.',
  },
  {
    name: 'page_map',
    description: 'Which ids and classes an itch.io page type has, what is stable to select, and the breakpoints to test.',
    inputSchema: { type: 'object', properties: { page: PAGE }, required: ['page'] },
    run: ({ page }) => {
      if (!PAGES.includes(page)) throw new BadRequest(`page must be one of ${PAGES.join(', ')}`);
      return pageMap(page) || 'The knowledge base is not deployed with this server.';
    },
  },
  {
    name: 'list_effects',
    description: 'The ready-made effects this service offers, the config field that turns each on, the pages it works on, and whether it needs the @import link (per visit) or is pasted.',
    inputSchema: { type: 'object', properties: {} },
    run: () => IDEAS.map((key) => ({
      key,
      name: EN.ideas[`${key}_name`],
      what: EN.ideas[`${key}_text`],
      pages: IDEA_PAGES[key],
      delivery: PER_VISIT.includes(key) ? 'link (per visit)' : 'pasted',
      field: key === 'title' ? '{ text, fonts }' : key === 'greeting' ? '{ first, others }' : 'true',
    })),
  },
  {
    name: 'validate_css',
    description: 'Check CSS against the knowledge base\'s rules for an itch.io page. Each problem has its rule id (R1–R24), level, message and line. Give the page\'s HTML (bio, description or post) to also check classes itch strips and the h1 count.',
    inputSchema: {
      type: 'object',
      properties: {
        css: { type: 'string', maxLength: 50000 },
        page: PAGE,
        html: { type: 'string', maxLength: 50000, description: 'Optional: the bio, description or devlog post HTML' },
        banner: { type: 'boolean', description: 'The theme shows a banner image (itch then hides its own h1)' },
        html5: { type: 'boolean', description: 'Project whose game runs in the browser' },
      },
      required: ['css', 'page'],
    },
    run: (args, ctx) => problemsFor(args, ctx.ip).then((problems) => ({ problems, ok: !problems.some((p) => p.level === 'error') })),
  },
  {
    name: 'measure_css',
    description: 'Size of CSS as itch counts it and whether it fits the page type\'s cap (profile: 5,120 UTF-8 bytes, refused if over; project and devlog: no cap; jam: 20,410 characters known to save).',
    inputSchema: { type: 'object', properties: { css: { type: 'string' }, page: { type: 'string', enum: ['profile', 'project', 'jam'] } }, required: ['css', 'page'] },
    run: ({ css, page }) => {
      if (typeof css !== 'string' || !['profile', 'project', 'jam'].includes(page)) throw new BadRequest('css: text; page: profile, project or jam');
      return measure(css, page);
    },
  },
  {
    name: 'save_config',
    description: 'Save a config on this service and get what the user takes to itch: either CSS to paste into the Custom CSS field, or the @import link (when it has per-visit effects or a profile\'s CSS is too big), plus the HTML the effects need in the bio and a secret edit link for the web editor. Give the user the edit link: anyone with it can change the CSS.',
    inputSchema: { type: 'object', properties: { config: CONFIG_SCHEMA }, required: ['config'] },
    save: true,
    run: async ({ config }, ctx) => {
      if (paused()) throw new BadRequest('saving is paused for now');
      const { id, key, form, bio, link } = await create(ctx.origin, config);
      const out = exportFor(form);
      return {
        editLink: `${ctx.origin}/#edit=${id}.${key}`,
        ...(out.mode === 'paste' ? { paste: out.css, bytes: out.bytes, max: out.max, ...(out.over ? { warning: 'longer than the 20,410 characters known to save on a jam' } : {}) } : { link, why: out.reason }),
        ...(bio ? { bio } : {}),
      };
    },
  },
];

const reply = (id, result) => ({ jsonrpc: '2.0', id, result });
const error = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

// one JSON-RPC message → its reply, or null for a notification
export async function handleMessage(msg, ctx) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return error(msg?.id ?? null, -32600, 'invalid request');
  const { id, method, params = {} } = msg;
  if (id === undefined) return null; // notifications (initialized, cancelled): nothing to answer
  const tools = TOOLS.filter((t) => !t.save || ctx.save);
  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'itch-live-css', version: '1.0.0' },
        instructions: 'Custom CSS for itch.io pages. Call get_rules before writing CSS, page_map for selectors, validate_css on every draft until it has no errors, then save_config (or give the CSS to paste).',
      });
    case 'ping':
      return reply(id, {});
    case 'tools/list':
      return reply(id, { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params.name);
      if (!tool) return error(id, -32602, `unknown tool: ${params.name}`);
      try {
        const out = await tool.run(params.arguments ?? {}, ctx);
        const text = typeof out === 'string' ? out : JSON.stringify(out, null, 1);
        return reply(id, { content: [{ type: 'text', text }], ...(typeof out === 'object' && !Array.isArray(out) ? { structuredContent: out } : {}) });
      } catch (err) {
        if (!(err instanceof BadRequest)) throw err;
        return reply(id, { content: [{ type: 'text', text: err.message }], isError: true });
      }
    }
    default:
      return error(id, -32601, `unknown method: ${method}`);
  }
}
