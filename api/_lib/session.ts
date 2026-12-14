import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  CUSTOMER_COOKIE_NAME,
  OWNER_COOKIE_NAME,
  type CustomerSession,
  parseCookies,
  verifyCustomerToken,
  verifyOwnerToken,
} from './auth.js';
import { sendError } from './http.js';

export function ensureMethod(
  req: IncomingMessage,
  res: ServerResponse,
  allowed: string | string[]
): boolean {
  const list = Array.isArray(allowed) ? allowed : [allowed];
  const method = req.method?.toUpperCase() ?? '';
  if (!list.includes(method)) {
    res.setHeader('Allow', list.join(', '));
    sendError(res, 405, 'METODE_TIDAK_DIIZINKAN', `Metode ${method} tidak diizinkan.`);
    return false;
  }
  return true;
}

export async function requireOwnerSession(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[OWNER_COOKIE_NAME];
  if (!token || !(await verifyOwnerToken(token))) {
    sendError(res, 401, 'TIDAK_TEROTORISASI', 'Sesi owner tidak valid atau telah berakhir.');
    return false;
  }
  return true;
}

export async function requireCustomerSession(
  req: IncomingMessage,
  res: ServerResponse
): Promise<CustomerSession | null> {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[CUSTOMER_COOKIE_NAME];
  if (!token) {
    sendError(res, 401, 'TIDAK_TEROTORISASI', 'Sesi pelanggan tidak valid atau telah berakhir.');
    return null;
  }
  const session = await verifyCustomerToken(token);
  if (!session) {
    sendError(res, 401, 'TIDAK_TEROTORISASI', 'Sesi pelanggan tidak valid atau telah berakhir.');
    return null;
  }
  return session;
}
