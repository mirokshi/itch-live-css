// The MCP server: the protocol handshake, each tool over HTTP (api/mcp.js), and the stdio launcher.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

process.env.FAKE_STORE = join(mkdtempSync(join(tmpdir(), 'mcp-test-')), 'store.json'); // save_config's store, not web/.data
const { POST, GET } = await import('../api/mcp.js');

let next = 1;
const rpc = async (method, params) => {
  const res = await POST(new Request('https://x.test/api/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: next++, method, params }) }));
  return res.json();
};
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;

test('handshake: the client\'s protocol version echoed, tools only, notifications get 202', async () => {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.deepEqual(init.result.capabilities, { tools: {} });
  assert.equal((await rpc('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
  const note = await POST(new Request('https://x.test/api/mcp', { method: 'POST', body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' }));
  assert.equal(note.status, 202);
  assert.equal(GET().status, 405);
  assert.equal((await rpc('nope')).error.code, -32601);
  const { tools } = (await rpc('tools/list')).result;
  assert.deepEqual(tools.map((t) => t.name), ['get_rules', 'page_map', 'list_effects', 'validate_css', 'measure_css', 'save_config']);
});

test('knowledge tools: the rules, a page map, the effects', async () => {
  assert.match((await call('get_rules', {})).content[0].text, /Start every style-rule selector with `#wrapper`/);
  const jam = (await call('page_map', { page: 'jam' })).content[0].text;
  assert.match(jam, /\*\*Jam overview\*\*/);
  assert.doesNotMatch(jam, /\*\*Profile\*\*/);
  assert.equal((await call('page_map', { page: 'shop' })).isError, true);
  const effects = JSON.parse((await call('list_effects', {})).content[0].text);
  assert.deepEqual(effects.find((e) => e.key === 'tilt').pages, ['profile']);
  assert.equal(effects.find((e) => e.key === 'title').delivery, 'link (per visit)');
});

test('validate_css and measure_css', async () => {
  const bad = (await call('validate_css', { css: 'body{color:red}', page: 'project' })).structuredContent;
  assert.equal(bad.ok, false);
  assert.equal(bad.problems[0].rule, 'R2');
  assert.match(bad.problems[0].title, /#wrapper/);
  const good = (await call('validate_css', { css: '#wrapper .custom-a{color:red}#wrapper :focus-visible{outline:2px solid}', page: 'profile' })).structuredContent;
  assert.deepEqual(good, { problems: [], ok: true });
  const m = (await call('measure_css', { css: 'é'.repeat(3000), page: 'profile' })).structuredContent;
  assert.equal(m.bytes, 6000);
  assert.equal(m.fits, false);
});

test('save_config: pasted CSS when it fits, the link for per-visit effects, an edit link always', async () => {
  const pasted = (await call('save_config', { config: { accent: '#ffc857', page: 'project', css: '#wrapper{color:red}', reveal: true } })).structuredContent;
  assert.match(pasted.editLink, /^https:\/\/x\.test\/#edit=[\w-]{8}\.[\w-]+$/);
  assert.match(pasted.paste, /^#wrapper\{color:red\}/);
  assert.equal(pasted.link, undefined);
  const linked = (await call('save_config', { config: { accent: '#ffc857', title: { text: 'Me', fonts: ['syne', 'mono'] } } })).structuredContent;
  assert.match(linked.link, /^@import url\("https:\/\/x\.test\/c\/[\w-]{8}\.css"\);/);
  assert.equal(linked.why, 'effects');
  assert.match(linked.bio, /custom-title/);
  assert.equal((await call('save_config', { config: { accent: 'red' } })).isError, true);
});

test('stdio: one reply per line, no save_config', async () => {
  const child = spawn(process.execPath, [new URL('../bin/mcp.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.end(['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}', '{"jsonrpc":"2.0","method":"notifications/initialized"}', '{"jsonrpc":"2.0","id":2,"method":"tools/list"}', ''].join('\n'));
  let out = '';
  for await (const chunk of child.stdout) out += chunk;
  const [init, list, ...rest] = out.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(rest.length, 0);
  assert.equal(init.result.serverInfo.name, 'itch-live-css');
  assert.equal(list.result.tools.some((t) => t.name === 'save_config'), false);
});
