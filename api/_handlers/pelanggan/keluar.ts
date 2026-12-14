import type { IncomingMessage, ServerResponse } from 'node:http';
import { CUSTOMER_COOKIE_NAME, buildClearCookie } from '../../_lib/auth.js';
import { appendSetCookie, sendJson } from '../../_lib/http.js';
import { ensureMethod } from '../../_lib/session.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ensureMethod(req, res, 'POST')) return;

  appendSetCookie(res, buildClearCookie(CUSTOMER_COOKIE_NAME));
  sendJson(res, 200, { ok: true });
}
