import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import type { LedgerRepository } from '../src/modules/ledger/repository.js';

const owner = '11111111-1111-4111-8111-111111111111';
const config = readConfig({ LOG_LEVEL: 'silent' });

test('unconfigured API is live but never reports ready or permits ledger access', async () => {
  const app = buildApp({ config });
  try {
    assert.equal((await app.inject('/health/live')).statusCode, 200);
    const ready = await app.inject('/health/ready');
    assert.equal(ready.statusCode, 503);
    assert.equal(ready.json().checks.database, 'not_configured');
    const customers = await app.inject('/v1/customers');
    assert.equal(customers.statusCode, 503);
    assert.equal(customers.json().error.code, 'AUTH_NOT_CONFIGURED');
    assert.ok(customers.json().error.requestId);
  } finally {
    await app.close();
  }
});

test('authentication fails closed and protected data is never cached', async () => {
  const app = buildApp({
    config: { ...config, supabaseUrl: 'https://example.supabase.co' },
    verifyToken: async () => {
      throw new Error('bad token');
    },
  });
  try {
    for (const authorization of [undefined, 'Bearer forged', 'Basic abc']) {
      const response = await app.inject({
        url: '/v1/me',
        headers: authorization ? { authorization } : {},
      });
      assert.equal(response.statusCode, 401);
      assert.equal(response.headers['cache-control'], 'no-store');
      assert.equal(response.json().error.message.includes('bad token'), false);
    }
  } finally {
    await app.close();
  }
});

test('API validates inputs and uses the verified identity, not a request owner', async () => {
  let seenOwner = '';
  const repository = {
    ready: async () => true,
    listCustomers: async (userId: string) => {
      seenOwner = userId;
      return { items: [], total: 0, limit: 20, offset: 0 };
    },
  } as unknown as LedgerRepository;
  const app = buildApp({
    config: { ...config, supabaseUrl: 'https://example.supabase.co' },
    verifyToken: async () => ({ id: owner }),
    repository,
  });
  const headers = { authorization: 'Bearer signed-token' };
  try {
    assert.equal((await app.inject({ url: '/v1/customers', headers })).statusCode, 200);
    assert.equal(seenOwner, owner);
    for (const url of [
      '/v1/customers?limit=101',
      '/v1/customers?offset=-1',
      '/v1/entries?customerId=wrong',
    ]) {
      const result = await app.inject({ url, headers });
      assert.equal(result.statusCode, 400);
      assert.equal(result.json().error.code, 'VALIDATION_ERROR');
    }
    const result = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers,
      payload: { name: 'Ravi', ownerId: owner },
    });
    assert.equal(result.statusCode, 400);
    assert.equal(
      (await app.inject({ method: 'POST', url: '/v1/entries', headers, payload: {} })).statusCode,
      400,
    );
  } finally {
    await app.close();
  }
});

test('unexpected failures return a safe error without exposing connection information', async () => {
  const app = buildApp({
    config: { ...config, supabaseUrl: 'https://example.supabase.co' },
    verifyToken: async () => ({ id: owner }),
    repository: {
      ready: async () => true,
      overview: async () => {
        throw new Error('postgres://secret');
      },
    } as unknown as LedgerRepository,
  });
  try {
    const response = await app.inject({
      url: '/v1/overview',
      headers: { authorization: 'Bearer token' },
    });
    assert.equal(response.statusCode, 500);
    assert.equal(response.body.includes('postgres://secret'), false);
  } finally {
    await app.close();
  }
});

test('environment validation rejects partial or insecure configuration', () => {
  assert.throws(() => readConfig({ DATABASE_URL: 'https://example.com' }));
  assert.throws(() => readConfig({ SUPABASE_URL: 'http://example.com' }));
  assert.throws(() => readConfig({ PORT: '0' }));
  assert.throws(() =>
    readConfig({
      DATABASE_URL: 'postgresql://user:pass@db.example/db?sslmode=no-verify',
      DATABASE_SSL: 'require',
    }),
  );
});

test('auth configuration rejects query and fragment URLs and canonicalizes an HTTPS origin', () => {
  for (const supabaseUrl of [
    'https://example.supabase.co/?redirect=private-config',
    'https://example.supabase.co/#private-config',
  ]) {
    assert.throws(
      () => readConfig({ SUPABASE_URL: supabaseUrl }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /SUPABASE_URL/);
        assert.doesNotMatch(error.message, /private-config/);
        return true;
      },
    );
  }
  assert.equal(
    readConfig({ SUPABASE_URL: 'https://EXAMPLE.supabase.co:443/.' }).supabaseUrl,
    'https://example.supabase.co',
  );
});

test('auth-provider and database availability failures never look like successful requests', async () => {
  const configured = { ...config, supabaseUrl: 'https://example.supabase.co' };
  const unavailable = buildApp({
    config: configured,
    verifyToken: async () => {
      throw new TypeError('fetch failed');
    },
  });
  try {
    const result = await unavailable.inject({
      url: '/v1/me',
      headers: { authorization: 'Bearer token' },
    });
    assert.equal(result.statusCode, 503);
    assert.equal(result.json().error.code, 'SERVICE_UNAVAILABLE');
  } finally {
    await unavailable.close();
  }
  const missingDatabase = buildApp({
    config: configured,
    verifyToken: async () => ({ id: owner }),
  });
  try {
    const result = await missingDatabase.inject({
      url: '/v1/customers',
      headers: { authorization: 'Bearer token' },
    });
    assert.equal(result.statusCode, 503);
    assert.equal(result.json().error.code, 'DB_NOT_CONFIGURED');
  } finally {
    await missingDatabase.close();
  }
});
