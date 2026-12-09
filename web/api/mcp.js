// /api/mcp — the MCP server over "streamable HTTP", stateless: POST one JSON-RPC message (or a batch),
// get the reply as JSON; a notification gets 202. No sessions, so GET (the server-to-client stream)
// is 405. CORS is open: the tools only read public knowledge, check text and create configs, as the
// web's own API does for anyone (lib/mcp.js has the tools).

import { handleMessage } from '../lib/mcp.js';
import { BadRequest, readJson } from '../lib/http.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id',
};
const send = (body, status = 200) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Cache-Control': 'no-store', ...(body === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }) },
  });

export async function POST(request) {
  let msg;
  try {
    msg = await readJson(request);
  } catch (err) {
    if (!(err instanceof BadRequest)) throw err;
    return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: err.message } }, 400);
  }
  const ctx = {
    origin: new URL(request.url).origin,
    ip: request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local',
    save: true,
  };
  if (Array.isArray(msg)) {
    const replies = (await Promise.all(msg.slice(0, 20).map((m) => handleMessage(m, ctx)))).filter(Boolean);
    return replies.length ? send(replies) : send(null, 202);
  }
  const reply = await handleMessage(msg, ctx);
  return reply ? send(reply) : send(null, 202);
}

export const OPTIONS = () => send(null, 204);
export const GET = () => send({ error: 'POST JSON-RPC messages to this URL; no server-to-client stream' }, 405);
