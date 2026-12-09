// /api/validate — POST { css, page, html?, banner?, html5? } → { problems: [{ rule, level, message, title }] }
// (lib/validate.js says what is checked).

import { handle, json, readJson } from '../lib/http.js';
import { problemsFor } from '../lib/validate.js';

export const POST = (request) =>
  handle(async () => {
    // R10's status and type need the @imports' answers (lib/imports.js: public hosts only, cached, capped
    // per caller; on Vercel x-real-ip is the client's address, set by its edge)
    const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
    return json({ problems: await problemsFor((await readJson(request)) ?? {}, ip) });
  });
