import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

export function loadLocalEnvForTests(): void {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

export interface MockApiResult<T = unknown> {
  status: number;
  headers: Record<string, string | string[]>;
  setCookies: string[];
  body: T;
}

export async function invokeHandler<T = unknown>(
  handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>,
  options: {
    method: string;
    url?: string;
    body?: unknown;
    cookie?: string;
  }
): Promise<MockApiResult<T>> {
  const headers: Record<string, string | string[]> = {};
  if (options.cookie) {
    headers.cookie = options.cookie;
  }

  const req = {
    method: options.method,
    url: options.url ?? '/',
    headers,
    body: options.body,
  } as unknown as IncomingMessage;

  const resHeaders: Record<string, string | string[]> = {};
  let rawBody = '';

  const res = {
    statusCode: 200,
    setHeader(name: string, value: string | number | readonly string[]) {
      const key = name.toLowerCase();
      resHeaders[key] = Array.isArray(value) ? value.map(String) : String(value);
      return this;
    },
    getHeader(name: string) {
      return resHeaders[name.toLowerCase()];
    },
    end(chunk?: unknown) {
      if (chunk !== undefined && chunk !== null) {
        rawBody += String(chunk);
      }
      return this;
    },
  } as unknown as ServerResponse;

  await handler(req, res);

  const rawSetCookie = resHeaders['set-cookie'];
  const setCookies = Array.isArray(rawSetCookie)
    ? rawSetCookie
    : rawSetCookie
      ? [rawSetCookie]
      : [];

  return {
    status: res.statusCode,
    headers: resHeaders,
    setCookies,
    body: (rawBody ? JSON.parse(rawBody) : null) as T,
  };
}

export function extractCookiePair(setCookies: string[], cookieName: string): string {
  const found = setCookies.find((c) => c.startsWith(`${cookieName}=`));
  if (!found) {
    throw new Error(`Cookie ${cookieName} tidak ditemukan pada Set-Cookie.`);
  }
  return found.split(';')[0];
}
