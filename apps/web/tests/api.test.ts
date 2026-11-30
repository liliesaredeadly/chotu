import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError } from '../src/lib/api';

test('interrupted successful writes have an uncertain outcome and retain a retry identity', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (_input, options) => {
    assert.equal(new Headers(options?.headers).get('Idempotency-Key'), 'request-identity');
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer session-token');
    assert.equal(options?.cache, 'no-store');
    return new Response('{"id":', { status: 201, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    await assert.rejects(
      api('/v1/entries', 'session-token', {
        method: 'POST',
        body: { amountPaise: 29 },
        idempotencyKey: 'request-identity',
      }),
      (error: unknown) => error instanceof ApiError && error.code === 'NETWORK_UNCERTAIN',
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('HTTP failures expose a code and request id without trusting server text', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          code: 'UNAUTHORIZED',
          requestId: 'trace-id',
          message: 'internal provider details',
        },
      }),
      { status: 401 },
    );
  try {
    await assert.rejects(
      api('/v1/overview', 'expired'),
      (error: unknown) =>
        error instanceof ApiError &&
        error.status === 401 &&
        error.requestId === 'trace-id' &&
        !error.message.includes('internal'),
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('an intentional stale-read cancellation remains distinguishable from uncertain writes', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = async () => {
    throw new DOMException('Cancelled', 'AbortError');
  };
  try {
    await assert.rejects(
      api('/v1/customers', 'token', { signal: controller.signal }),
      (error: unknown) => error instanceof DOMException && error.name === 'AbortError',
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('a financial POST server failure cannot prove that its write did not commit', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('upstream timeout after commit', { status: 504 });
  try {
    await assert.rejects(
      api('/v1/entries', 'token', {
        method: 'POST',
        body: { amountPaise: 500 },
        idempotencyKey: 'retry-key',
      }),
      (failure: unknown) => failure instanceof ApiError && failure.code === 'NETWORK_UNCERTAIN',
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('customer create and edit gateway failures preserve an uncertain outcome', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('upstream timeout after commit', { status: 504 });
  try {
    for (const [path, method] of [
      ['/v1/customers', 'POST'],
      ['/v1/customers/customer-id', 'PATCH'],
    ] as const) {
      await assert.rejects(
        api(path, 'token', { method, body: { name: 'Ravi', phone: '+919876543210' } }),
        (failure: unknown) => failure instanceof ApiError && failure.code === 'NETWORK_UNCERTAIN',
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});

test('read-only AI requests retain actionable application errors on HTTP 503', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json(
      { error: { code: 'AI_QUOTA_EXCEEDED', requestId: 'quota-trace' } },
      { status: 503 },
    );
  try {
    await assert.rejects(
      api('/v1/assistant/understand', 'token', {
        method: 'POST',
        body: { transcript: 'Ravi paid 50', language: 'en' },
      }),
      (failure: unknown) =>
        failure instanceof ApiError &&
        failure.code === 'AI_QUOTA_EXCEEDED' &&
        failure.requestId === 'quota-trace',
    );
  } finally {
    globalThis.fetch = original;
  }
});
