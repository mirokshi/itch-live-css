// The editor's AI assistant, with the user's own API key: the browser calls the provider straight away,
// so the key goes nowhere else (not to this site). The model answers with a config (accent, effects,
// CSS), never loose text; the CSS goes through /api/validate and back to the model until it has no
// errors (at most ROUNDS answers), then the editor shows it and the user applies it or not.
//
// Its context comes from this site's MCP server (/api/mcp): the knowledge base's rules, the page map
// and the effects, so the assistant and outside AIs read the same thing.
//
// shortcut: plain fetch, no provider SDKs (no new dependencies, and one adapter per provider); move to
// the providers' SDKs if the adapters grow past one request shape each.

import { IDEA_PAGES, IDEAS } from './ideas.js';

export const ROUNDS = 3;
// effects the assistant may turn on: every one but the title and greeting, which need the user's own text
export const CHOOSABLE =IDEAS.filter((k) => k !== 'title' && k !== 'greeting');

export const PROVIDERS = {
  anthropic: { name: 'Anthropic (Claude)', model: 'claude-opus-5-5', keyHint: 'sk-ant-…' },
  openai: { name: 'OpenAI', model: 'gpt-5', keyHint: 'sk-…' },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'accent', 'effects', 'css'],
  properties: {
    summary: { type: 'string', description: 'One or two sentences, in the user\'s language, on what you made' },
    accent: { type: 'string', description: 'Accent colour as #rrggbb' },
    effects: { type: 'array', items: { type: 'string', enum: CHOOSABLE }, description: 'Ready-made effects to turn on' },
    css: { type: 'string', description: 'The CSS for the Custom CSS field, readable (not minified)' },
  },
};

// one request to the provider → the parsed config, or an Error with a message for the user
async function ask({ provider, key, model, system, messages }) {
  let res;
  if (provider === 'anthropic') {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
        'anthropic-dangerous-direct-browser-access': 'true', // the key is the user's own, typed into their browser
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 16000,
        system,
        cache_control: { type: 'ephemeral' }, // the rules repeat on every round
        messages,
        output_config: { format: { type: 'json_schema', schema: SCHEMA } },
        fallbacks: 'default',
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    if (body.stop_reason === 'refusal') throw new Error('the model declined this request');
    if (body.stop_reason === 'max_tokens') throw new Error('the answer was cut off: ask for less');
    return parse(body.content?.find((b) => b.type === 'text')?.text);
  }
  if (provider === 'openai') {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, ...messages],
        response_format: { type: 'json_schema', json_schema: { name: 'itch_css', strict: true, schema: SCHEMA } },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    const msg = body.choices?.[0]?.message;
    if (msg?.refusal) throw new Error(msg.refusal);
    return parse(msg?.content);
  }
  throw new Error(`unknown provider ${provider}`);
}

function parse(text) {
  try {
    const out = JSON.parse(text);
    if (typeof out.css !== 'string' || !Array.isArray(out.effects)) throw new Error();
    return out;
  } catch {
    throw new Error('the model\'s answer was not a config');
  }
}

// a tool of this site's MCP server → its text
async function tool(name, args = {}) {
  const res = await fetch('/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  return (await res.json()).result?.content?.[0]?.text ?? '';
}

export async function systemPrompt(page, lang) {
  const [rules, map, effects] = await Promise.all([tool('get_rules'), tool('page_map', { page }), tool('list_effects')]);
  return [
    `You write custom CSS for an itch.io ${page} page, for someone who may not code. Answer with a config: an accent colour, the ready-made effects to turn on, and the CSS. Write the summary in ${lang === 'es' ? 'Spanish' : 'English'}.`,
    'Follow every rule below. Start every selector with #wrapper, put variables on #wrapper, never hide itch\'s UI, prefix @keyframes with custom-, wrap motion in the reduced-motion block and include a visible focus ring. Prefer a ready-made effect to writing the same thing in CSS, and only pick effects whose pages include this one.',
    'If the user already has CSS, change it rather than starting over, and keep what they did not ask to change.',
    `# Rules (knowledge base §0)\n\n${rules}`,
    `# Page map for "${page}" (knowledge base §3)\n\n${map}`,
    `# Ready-made effects\n\n${effects}`,
  ].join('\n\n');
}

// → { config: { summary, accent, effects, css }, problems, rounds }; onStep(n) reports each round
export async function runAssistant({ provider, key, model, request, page, css, html, accent, effects = [], lang, onStep = () => {} }) {
  const system = await systemPrompt(page, lang);
  const messages = [{
    role: 'user',
    content: `${request}\n\nCurrent accent: ${accent}\nEffects on now: ${effects.join(', ') || 'none'} (your list replaces it)\nCurrent CSS:\n${css.trim() || '(empty)'}${html.trim() ? `\n\nThe page's HTML (bio, description or post):\n${html}` : ''}`,
  }];
  let config;
  let problems = [];
  let round = 0;
  while (round < ROUNDS) {
    onStep(++round);
    config = await ask({ provider, key, model: model || PROVIDERS[provider].model, system, messages });
    config.effects = config.effects.filter((k) => CHOOSABLE.includes(k) && IDEA_PAGES[k].includes(page));
    if (!/^#[0-9a-f]{6}$/i.test(config.accent)) config.accent = accent;
    const res = await fetch('/api/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ css: config.css, page, html }),
    });
    problems = (await res.json()).problems ?? [];
    const errors = problems.filter((p) => p.level === 'error');
    if (!errors.length) break;
    messages.push(
      { role: 'assistant', content: JSON.stringify(config) },
      { role: 'user', content: `The validator found errors. Fix them and answer with the whole config again:\n${errors.map((p) => `- ${p.rule}${p.line ? ` (line ${p.line})` : ''}: ${p.message}`).join('\n')}` },
    );
  }
  return { config, problems, rounds: round };
}
