// The editor's assistant (src/assistant.js) against a fake provider, a fake /api/mcp and a fake
// /api/validate: the request it sends, the validator loop and how it cleans the answer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAssistant } from '../src/assistant.js';

function fake(answers, { provider = 'anthropic' } = {}) {
  const sent = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (url === '/api/mcp') return Response.json({ result: { content: [{ type: 'text', text: `[${body.params.name}]` }] } });
    if (url === '/api/validate') {
      const bad = body.css.includes('body{');
      return Response.json({ problems: bad ? [{ rule: 'R2', level: 'error', line: 1, message: 'start with #wrapper' }] : [{ rule: 'R19', level: 'warning', message: 'ring' }] });
    }
    sent.push({ url, headers: opts.headers, body });
    const answer = JSON.stringify(answers.shift());
    return provider === 'anthropic'
      ? Response.json({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: answer }] })
      : Response.json({ choices: [{ message: { content: answer } }] });
  };
  return sent;
}
const base = { key: 'k', request: 'dark blue', page: 'profile', css: '', html: '', accent: '#ffc857', lang: 'en' };

test('Anthropic: structured output, the rules as system prompt, and a second round with the validator\'s errors', async () => {
  const sent = fake([
    { summary: 'a', accent: '#112233', effects: ['tilt'], css: 'body{color:red}' },
    { summary: 'b', accent: 'blue', effects: ['tilt', 'unveil', 'nope'], css: '#wrapper{color:red}' },
  ]);
  const steps = [];
  const { config, problems, rounds } = await runAssistant({ ...base, provider: 'anthropic', model: '', onStep: (n) => steps.push(n) });
  assert.equal(rounds, 2);
  assert.deepEqual(steps, [1, 2]);
  assert.equal(config.css, '#wrapper{color:red}');
  assert.deepEqual(config.effects, ['tilt']); // unveil isn't for profiles, nope isn't an effect
  assert.equal(config.accent, '#ffc857'); // "blue" isn't #rrggbb: the current one stays
  assert.equal(problems[0].level, 'warning');
  const [first, second] = sent;
  assert.equal(first.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(first.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(first.headers['x-api-key'], 'k');
  assert.equal(first.body.model, 'claude-opus-5-5');
  assert.equal(first.body.output_config.format.type, 'json_schema');
  assert.equal(first.body.temperature, undefined);
  assert.match(first.body.system, /\[get_rules\][\s\S]*\[page_map\][\s\S]*\[list_effects\]/);
  assert.equal(second.body.messages.length, 3);
  assert.match(second.body.messages[2].content, /R2 \(line 1\): start with #wrapper/);
});

test('OpenAI: strict json_schema, stops at the first clean answer', async () => {
  const sent = fake([{ summary: 'a', accent: '#112233', effects: [], css: '#wrapper{}' }], { provider: 'openai' });
  const { rounds, config } = await runAssistant({ ...base, provider: 'openai', model: 'gpt-x' });
  assert.equal(rounds, 1);
  assert.equal(config.accent, '#112233');
  assert.equal(sent[0].headers.authorization, 'Bearer k');
  assert.equal(sent[0].body.response_format.json_schema.strict, true);
  assert.equal(sent[0].body.messages[0].role, 'system');
});

test('refusals and broken answers become errors for the user', async () => {
  globalThis.fetch = async (url) => (url.startsWith('/api/')
    ? Response.json({ result: { content: [{ text: '' }] } })
    : Response.json({ stop_reason: 'refusal', content: [] }));
  await assert.rejects(runAssistant({ ...base, provider: 'anthropic' }), /declined/);
  globalThis.fetch = async (url) => (url.startsWith('/api/')
    ? Response.json({ result: { content: [{ text: '' }] } })
    : Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }));
  await assert.rejects(runAssistant({ ...base, provider: 'anthropic' }), /not a config/);
});
