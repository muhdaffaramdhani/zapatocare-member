import type { ApiErrorPayload } from '../shared/types.js';

export class ApiClientError extends Error {
  readonly status: number;
  readonly kode: string;
  readonly maks?: number;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.pesan || 'Terjadi kesalahan pada server.');
    this.name = 'ApiClientError';
    this.status = status;
    this.kode = payload.kode || 'KESALAHAN_SERVER';
    this.maks = payload.maks;
  }
}

const getCache = new Map<string, unknown>();
const inflightGet = new Map<string, Promise<unknown>>();

export function getCached<T>(path: string): T | undefined {
  return getCache.get(path) as T | undefined;
}

export function invalidateApiCache(): void {
  getCache.clear();
}

export function prefetchApi(paths: string[]): void {
  for (const path of paths) {
    if (getCache.has(path) || inflightGet.has(path)) continue;
    void apiRequest(path).catch(() => undefined);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const { method = 'GET', body, signal } = options;

  if (method !== 'GET') {
    getCache.clear();
  } else if (!signal) {
    const pending = inflightGet.get(path);
    if (pending) return pending as Promise<T>;
  }

  const run = async (): Promise<T> => {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });

    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const errPayload = (parsed ?? {
        kode: 'KESALAHAN_SERVER',
        pesan: `Permintaan gagal (${res.status}).`,
      }) as ApiErrorPayload;
      throw new ApiClientError(res.status, errPayload);
    }

    if (method === 'GET') {
      getCache.set(path, parsed);
    }

    return parsed as T;
  };

  if (method === 'GET' && !signal) {
    const promise = run().finally(() => {
      inflightGet.delete(path);
    });
    inflightGet.set(path, promise);
    return promise;
  }

  return run();
}
