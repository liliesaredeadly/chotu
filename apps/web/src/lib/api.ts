import type { ApiErrorBody, Readiness } from '@chotu/contracts';
import { requestSignal } from './request-signal';

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    public requestId?: string,
  ) {
    super(code);
  }
}

export async function api<T>(
  path: string,
  token: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    idempotencyKey?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  const request = requestSignal(options.signal, options.timeoutMs);
  try {
    const response = await fetch(`/api${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      signal: request.signal,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
      const writesRecord =
        (options.method === 'POST' && ['/v1/entries', '/v1/customers'].includes(path)) ||
        (options.method === 'PATCH' && /^\/v1\/customers\/[^/?]+$/.test(path));
      if (writesRecord && response.status >= 500) {
        throw new ApiError('NETWORK_UNCERTAIN', response.status, body?.error?.requestId);
      }
      throw new ApiError(
        body?.error?.code || 'SERVICE_UNAVAILABLE',
        response.status,
        body?.error?.requestId,
      );
    }
    return (await response.json()) as T;
  } catch (error) {
    if (options.signal?.aborted || error instanceof ApiError) throw error;
    // A write can commit before response headers or its JSON body are interrupted.
    throw new ApiError('NETWORK_UNCERTAIN', 0);
  } finally {
    request.dispose();
  }
}

export async function readiness(signal: AbortSignal): Promise<Readiness> {
  const request = requestSignal(signal, 10_000);
  try {
    const response = await fetch('/api/health/ready', {
      cache: 'no-store',
      signal: request.signal,
    });
    const body = (await response.json()) as Readiness;
    if (!body.checks || !['ready', 'not_ready'].includes(body.status))
      throw new Error('Service unavailable');
    return body;
  } finally {
    request.dispose();
  }
}
