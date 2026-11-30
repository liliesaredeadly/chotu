import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { embeddedDatabase } from './database-helper.js';
import { exerciseLedger } from './ledger-suite.js';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';

test('PostgreSQL migrations and ledger preserve paise, idempotency, ownership and append-only records', async () => {
  const database = await embeddedDatabase();
  try {
    await exerciseLedger(database);
    const app = buildApp({
      config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
      repository: new PostgresLedgerRepository(database),
      verifyToken: async () => ({ id: '33333333-3333-4333-8333-333333333333' }),
    });
    const headers = { authorization: 'Bearer signed-test-token' };
    try {
      assert.equal((await app.inject('/health/ready')).statusCode, 200);
      const customer = await app.inject({
        method: 'POST',
        url: '/v1/customers',
        headers,
        payload: { name: 'HTTP Customer', phone: '+919876543213' },
      });
      assert.equal(customer.statusCode, 201);
      const payload = { customerId: customer.json().id, kind: 'udhaar', amountPaise: 12345 };
      const writeHeaders = { ...headers, 'idempotency-key': randomUUID() };
      const first = await app.inject({
        method: 'POST',
        url: '/v1/entries',
        headers: writeHeaders,
        payload,
      });
      assert.equal(first.statusCode, 201);
      const retry = await app.inject({
        method: 'POST',
        url: '/v1/entries',
        headers: writeHeaders,
        payload,
      });
      assert.equal(retry.statusCode, 200);
      assert.equal(first.json().id, retry.json().id);
      const fractional = await app.inject({
        method: 'POST',
        url: '/v1/entries',
        headers: { ...headers, 'idempotency-key': randomUUID() },
        payload: { ...payload, amountPaise: 1.5 },
      });
      assert.equal(fractional.statusCode, 400);
      const overview = await app.inject({ url: '/v1/overview', headers });
      assert.equal(overview.json().summary.outstandingPaise, 12345);
      assert.equal((await app.inject({ url: '/v1/entries', headers })).json().total, 1);
    } finally {
      await app.close();
    }
  } finally {
    await database.end();
  }
});
