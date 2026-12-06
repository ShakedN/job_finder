import type { ApiErrorResponse } from '@jobradar/shared';

const API_BASE = '/api';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body?: ApiErrorResponse,
  ) {
    const msg = body?.message;
    super(Array.isArray(msg) ? msg.join(', ') : (msg ?? `Request failed with ${status}`));
    this.name = 'ApiError';
  }
}

/** Thin typed wrapper around fetch for the JobRadar API. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...init?.headers },
  });
  const body: unknown = await res.json().catch(() => undefined);
  if (!res.ok) throw new ApiError(res.status, body as ApiErrorResponse | undefined);
  return body as T;
}
