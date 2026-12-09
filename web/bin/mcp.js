#!/usr/bin/env node
// The MCP server over stdio, for local clients (Claude Code, Gemini CLI, Cursor…): one JSON-RPC message
// per line in, one reply per line out. Same tools as /api/mcp except save_config (no store here).
//   claude mcp add itch-live-css -- node <repo>/web/bin/mcp.js

import { createInterface } from 'node:readline';
import { handleMessage } from '../lib/mcp.js';

const ctx = { origin: process.env.ITCH_LIVE_CSS_URL ?? 'https://itch-live-css-web.vercel.app', ip: 'local', save: false };
const write = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
    continue;
  }
  const replies = (await Promise.all((Array.isArray(msg) ? msg : [msg]).map((m) => handleMessage(m, ctx)))).filter(Boolean);
  if (replies.length) write(Array.isArray(msg) ? replies : replies[0]);
}
