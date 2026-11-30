import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { embeddedDatabase } from './database-helper.js';
import { migrate } from '../src/db/migrate.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

const owner = '11111111-1111-4111-8111-111111111111';
const stranger = '22222222-2222-4222-8222-222222222222';

test('reconciliation returns an immutable saved receipt or retires an unused key before a delayed write', async () => {
  const database = await embeddedDatabase();
  try {
    await migrate(database);
    const repo = new PostgresLedgerRepository(database);
    const customer = await repo.createCustomer(owner, {
      name: 'Reconciliation customer',
      phone: '+919876543210',
    });
    const second = await repo.createCustomer(owner, {
      name: 'Second customer',
      phone: '+919876543211',
    });
    const savedKey = randomUUID();
    const body = { customerId: customer.id, kind: 'udhaar' as const, amountPaise: 10029 };
    const saved = await repo.createEntry(owner, body, savedKey);
    assert.deepEqual(await repo.reconcileEntry(owner, customer.id, savedKey), {
      status: 'saved',
      entry: saved.entry,
    });
    await assert.rejects(() => repo.reconcileEntry(owner, second.id, savedKey), {
      code: 'IDEMPOTENCY_CONFLICT',
    });
    await assert.rejects(() => repo.reconcileEntry(stranger, customer.id, savedKey), {
      code: 'NOT_FOUND',
    });

    const uncertainKey = randomUUID();
    assert.deepEqual(await repo.reconcileEntry(owner, customer.id, uncertainKey), {
      status: 'not_saved',
    });
    assert.deepEqual(await repo.reconcileEntry(owner, customer.id, uncertainKey), {
      status: 'not_saved',
    });
    await assert.rejects(() => repo.createEntry(owner, body, uncertainKey), {
      code: 'REQUEST_RETIRED',
    });
    await assert.rejects(() => repo.createEntry(owner, body, uncertainKey.toUpperCase()), {
      code: 'REQUEST_RETIRED',
    });
    await assert.rejects(() => repo.reconcileEntry(owner, second.id, uncertainKey), {
      code: 'IDEMPOTENCY_CONFLICT',
    });
    assert.equal((await repo.listEntries(owner, { limit: 20, offset: 0 })).total, 1);
    assert.equal((await repo.getCustomer(owner, customer.id)).balancePaise, 10029);
    await assert.rejects(
      () => database.query('DELETE FROM ledger_request_retirements WHERE owner_id = $1', [owner]),
      /append-only/,
    );
  } finally {
    await database.end();
  }
});

test('reconciliation HTTP validates owned UUID references and keeps unknown keys out of financial history', async () => {
  const database = await embeddedDatabase();
  await migrate(database);
  const repo = new PostgresLedgerRepository(database);
  const customer = await repo.createCustomer(owner, {
    name: 'HTTP reconciliation',
    phone: '+919876543210',
  });
  const app = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository: repo,
    verifyToken: async () => ({ id: owner }),
  });
  const headers = { authorization: 'Bearer owner' };
  try {
    for (const payload of [
      {},
      { customerId: customer.id, idempotencyKey: 'invalid' },
      { customerId: customer.id, idempotencyKey: randomUUID(), ownerId: owner },
    ]) {
      assert.equal(
        (await app.inject({ method: 'POST', url: '/v1/entries/reconcile', headers, payload }))
          .statusCode,
        400,
      );
    }
    const key = randomUUID();
    const response = await app.inject({
      method: 'POST',
      url: '/v1/entries/reconcile',
      headers,
      payload: { customerId: customer.id, idempotencyKey: key },
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { status: 'not_saved' });
    const late = await app.inject({
      method: 'POST',
      url: '/v1/entries',
      headers: { ...headers, 'idempotency-key': key },
      payload: { customerId: customer.id, kind: 'udhaar', amountPaise: 100 },
    });
    assert.equal(late.statusCode, 409);
    assert.equal(late.json().error.code, 'REQUEST_RETIRED');
    assert.equal((await repo.listEntries(owner, { limit: 20, offset: 0 })).total, 0);
  } finally {
    await app.close();
    await database.end();
  }
});

test('reconciliation stays unavailable when authentication or persistence is not configured', async () => {
  for (const databaseMissing of [false, true]) {
    const app = buildApp({
      config: readConfig({
        LOG_LEVEL: 'silent',
        ...(databaseMissing ? { SUPABASE_URL: 'https://example.supabase.co' } : {}),
      }),
      ...(databaseMissing ? { verifyToken: async () => ({ id: owner }) } : {}),
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/entries/reconcile',
        headers: { authorization: 'Bearer test' },
        payload: { customerId: randomUUID(), idempotencyKey: randomUUID() },
      });
      assert.equal(response.statusCode, 503);
      assert.equal(
        response.json().error.code,
        databaseMissing ? 'DB_NOT_CONFIGURED' : 'AUTH_NOT_CONFIGURED',
      );
    } finally {
      await app.close();
    }
  }
});
