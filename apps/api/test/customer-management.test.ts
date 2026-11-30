import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { embeddedDatabase } from './database-helper.js';
import { migrate } from '../src/db/migrate.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

const owner = '11111111-1111-4111-8111-111111111111';
const otherOwner = '22222222-2222-4222-8222-222222222222';

test('customer API normalizes identity, protects edits and isolates profiles and histories', async () => {
  const database = await embeddedDatabase();
  await migrate(database);
  const repository = new PostgresLedgerRepository(database);
  const app = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository,
    verifyToken: async (token) => ({ id: token === 'other' ? otherOwner : owner }),
  });
  const headers = { authorization: 'Bearer owner' };
  const otherHeaders = { authorization: 'Bearer other' };
  try {
    const created = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers,
      payload: { name: 'रवि कुमार', phone: '98765 43210', customerCode: '  ravi-01 ' },
    });
    assert.equal(created.statusCode, 201);
    const customer = created.json();
    assert.equal(customer.phone, '+919876543210');
    assert.equal(customer.customerCode, 'RAVI-01');
    assert.equal(customer.version, 1);
    assert.equal(customer.balancePaise, 0);
    assert.ok(customer.createdAt);
    assert.ok(customer.updatedAt);

    for (const phone of ['9876543210', '+91 98765-43210', '919876543210']) {
      const duplicate = await app.inject({
        method: 'POST',
        url: '/v1/customers',
        headers,
        payload: { name: 'Another name', phone },
      });
      assert.equal(duplicate.statusCode, 409);
      assert.equal(duplicate.json().error.code, 'DUPLICATE_PHONE');
    }
    const codeDuplicate = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers,
      payload: { name: 'Different person', phone: '9876543211', customerCode: 'ravi-01' },
    });
    assert.equal(codeDuplicate.statusCode, 409);
    assert.equal(codeDuplicate.json().error.code, 'DUPLICATE_CUSTOMER_CODE');
    const sameOtherShop = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers: otherHeaders,
      payload: { name: 'Other shop', phone: '9876543210', customerCode: 'ravi-01' },
    });
    assert.equal(sameOtherShop.statusCode, 201);

    for (const search of ['रवि', '98765 43210', '919876543210', 'ravi-01', customer.id]) {
      const found = await app.inject({
        url: `/v1/customers?search=${encodeURIComponent(search)}`,
        headers,
      });
      assert.equal(found.statusCode, 200);
      assert.equal(found.json().total, 1, search);
      assert.equal(found.json().items[0].id, customer.id);
    }
    const second = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers,
      payload: { name: 'रवि कुमार', phone: '9876543212', customerCode: 'SECOND' },
    });
    assert.equal(second.statusCode, 201, 'same names with distinct identities are allowed');
    const secondUrl = `/v1/customers/${second.json().id}`;
    const secondPatch = {
      name: 'Same name',
      phone: '9876543212',
      customerCode: 'SECOND',
      version: 1,
    };
    for (const [changes, code] of [
      [{ phone: '+91 (98765) 43210' }, 'DUPLICATE_PHONE'],
      [{ customerCode: 'ravi-01' }, 'DUPLICATE_CUSTOMER_CODE'],
    ] as const) {
      const duplicateEdit = await app.inject({
        method: 'PATCH',
        url: secondUrl,
        headers,
        payload: { ...secondPatch, ...changes },
      });
      assert.equal(duplicateEdit.statusCode, 409);
      assert.equal(duplicateEdit.json().error.code, code);
      assert.equal((await app.inject({ url: secondUrl, headers })).json().version, 1);
    }
    const detailUrl = `/v1/customers/${customer.id}`;
    assert.equal((await app.inject({ url: detailUrl, headers: otherHeaders })).statusCode, 404);
    assert.equal(
      (await app.inject({ url: `${detailUrl}/entries`, headers: otherHeaders })).statusCode,
      404,
    );
    assert.equal((await app.inject({ url: `${detailUrl}/entries`, headers })).json().total, 0);

    const patch = { name: 'Ravi updated', phone: '9876543210', customerCode: 'SHOP-5', version: 1 };
    const updated = await app.inject({ method: 'PATCH', url: detailUrl, headers, payload: patch });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.json().version, 2);
    assert.equal(updated.json().id, customer.id);
    assert.equal(updated.json().createdAt, customer.createdAt);
    assert.equal(updated.json().customerCode, 'SHOP-5');
    const stale = await app.inject({ method: 'PATCH', url: detailUrl, headers, payload: patch });
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().error.code, 'CUSTOMER_VERSION_CONFLICT');
    const otherEdit = await app.inject({
      method: 'PATCH',
      url: detailUrl,
      headers: otherHeaders,
      payload: { ...patch, version: 2 },
    });
    assert.equal(otherEdit.statusCode, 404);
    const missingUrl = `/v1/customers/${randomUUID()}`;
    assert.equal((await app.inject({ url: missingUrl, headers })).statusCode, 404);
    assert.equal(
      (await app.inject({ method: 'PATCH', url: missingUrl, headers, payload: patch })).statusCode,
      404,
    );
    assert.equal((await app.inject({ url: `${missingUrl}/entries`, headers })).statusCode, 404);
    for (const extra of [
      { ownerId: otherOwner },
      { id: randomUUID() },
      { balancePaise: 100 },
      { createdAt: new Date().toISOString() },
    ]) {
      assert.equal(
        (
          await app.inject({
            method: 'PATCH',
            url: detailUrl,
            headers,
            payload: { ...patch, version: 2, ...extra },
          })
        ).statusCode,
        400,
      );
    }
    for (const [kind, amountPaise] of [
      ['udhaar', 10000],
      ['payment', 2500],
    ] as const) {
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/v1/entries',
            headers: { ...headers, 'idempotency-key': randomUUID() },
            payload: { customerId: customer.id, kind, amountPaise },
          })
        ).statusCode,
        201,
      );
    }
    assert.equal((await app.inject({ url: detailUrl, headers })).json().balancePaise, 7500);
    const all = await app.inject({ url: `${detailUrl}/entries?limit=1&offset=1`, headers });
    assert.equal(all.json().total, 2);
    assert.equal(all.json().items.length, 1);
    for (const kind of ['payment', 'udhaar']) {
      const history = await app.inject({ url: `${detailUrl}/entries?kind=${kind}`, headers });
      assert.equal(history.json().total, 1);
      assert.equal(history.json().items[0].kind, kind);
      assert.equal(history.json().items[0].customerName, 'Ravi updated');
    }
    for (const url of [
      '/v1/customers/not-a-uuid',
      `${detailUrl}/entries?kind=refund`,
      `${detailUrl}/entries?limit=101`,
    ]) {
      assert.equal((await app.inject({ url, headers })).statusCode, 400);
    }
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/customers',
          headers,
          payload: { name: 'Missing phone' },
        })
      ).statusCode,
      400,
    );
    const generated = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers,
      payload: { name: 'Generated code', phone: '9876543213', customerCode: ' ' },
    });
    assert.equal(generated.statusCode, 201);
    assert.match(generated.json().customerCode, /^C-[A-F0-9]{12}$/);
  } finally {
    await app.close();
    await database.end();
  }
});

test('customer migration preserves legacy null phones and blocks ambiguous duplicate records without modifying them', async () => {
  const initial = await readFile(
    new URL('../migrations/001_initial_ledger.sql', import.meta.url),
    'utf8',
  );
  const upgrade = await readFile(
    new URL('../migrations/002_customer_management.sql', import.meta.url),
    'utf8',
  );
  const database = await embeddedDatabase();
  try {
    await database.query(initial);
    const first = randomUUID();
    const second = randomUUID();
    await database.query(
      "INSERT INTO customers (id,owner_id,name,phone) VALUES ($1,$2,'First','9876543210'),($3,$2,'Second','+919876543210')",
      [first, owner, second],
    );
    await database.query(
      "INSERT INTO ledger_entries (id,owner_id,customer_id,kind,amount_paise,idempotency_key) VALUES ($1,$2,$3,'udhaar',12345,$4)",
      [randomUUID(), owner, first, randomUUID()],
    );
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      await assert.rejects(
        () => client.query(upgrade),
        /duplicate phone numbers exist within a shop/,
      );
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    assert.equal(
      Number(
        (await database.query<{ count: string }>('SELECT count(*) FROM customers')).rows[0]!.count,
      ),
      2,
    );
    assert.equal(
      Number(
        (await database.query<{ count: string }>('SELECT count(*) FROM ledger_entries')).rows[0]!
          .count,
      ),
      1,
    );
    const columns = await database.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name='customers' AND column_name='customer_code'",
    );
    assert.equal(columns.rows.length, 0, 'the failed migration is atomic');
    await database.query('UPDATE customers SET phone = NULL WHERE id = $1', [second]);
    const created = (
      await database.query<{ created_at: Date }>('SELECT created_at FROM customers WHERE id = $1', [
        second,
      ])
    ).rows[0]!.created_at;
    const retry = await database.connect();
    try {
      await retry.query('BEGIN');
      await retry.query(upgrade);
      await retry.query('COMMIT');
    } finally {
      retry.release();
    }
    const preserved = (
      await database.query<{
        customer_code: string;
        phone: null;
        created_at: Date;
        updated_at: Date;
        version: number;
      }>('SELECT * FROM customers WHERE id = $1', [second])
    ).rows[0]!;
    assert.equal(preserved.customer_code, second.replaceAll('-', '').toUpperCase());
    assert.equal(preserved.phone, null);
    assert.equal(new Date(preserved.created_at).toISOString(), new Date(created).toISOString());
    assert.equal(new Date(preserved.updated_at).toISOString(), new Date(created).toISOString());
    assert.equal(preserved.version, 1);
    // This test deliberately stops at schema002; production repositories require the latest schema.
    const originalBalance = await database.query<{ balance: string }>(
      "SELECT SUM(CASE WHEN kind = 'udhaar' THEN amount_paise ELSE -amount_paise END) AS balance FROM ledger_entries WHERE owner_id = $1 AND customer_id = $2",
      [owner, first],
    );
    assert.equal(Number(originalBalance.rows[0]!.balance), 12345);
  } finally {
    await database.end();
  }
});

test('customer readiness requires the latest migration and new endpoints fail closed without configuration', async () => {
  const database = await embeddedDatabase();
  const repository = new PostgresLedgerRepository(database);
  try {
    assert.equal(await repository.ready(), false);
    await migrate(database);
    assert.equal(await repository.ready(), true);
    await database.query(
      "DELETE FROM schema_migrations WHERE name = '002_customer_management.sql'",
    );
    assert.equal(await repository.ready(), false);
  } finally {
    await database.end();
  }
  const app = buildApp({ config: readConfig({ LOG_LEVEL: 'silent' }) });
  try {
    const id = randomUUID();
    for (const [method, url] of [
      ['GET', `/v1/customers/${id}`],
      ['PATCH', `/v1/customers/${id}`],
      ['GET', `/v1/customers/${id}/entries`],
    ] as const) {
      const response = await app.inject({ method, url });
      assert.equal(response.statusCode, 503);
      assert.equal(response.json().error.code, 'AUTH_NOT_CONFIGURED');
    }
  } finally {
    await app.close();
  }
  const noDatabase = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    verifyToken: async () => ({ id: owner }),
  });
  try {
    const id = randomUUID();
    for (const [method, url] of [
      ['GET', `/v1/customers/${id}`],
      ['PATCH', `/v1/customers/${id}`],
      ['GET', `/v1/customers/${id}/entries`],
    ] as const) {
      const response = await noDatabase.inject({
        method,
        url,
        headers: { authorization: 'Bearer verified' },
      });
      assert.equal(response.statusCode, 503);
      assert.equal(response.json().error.code, 'DB_NOT_CONFIGURED');
    }
  } finally {
    await noDatabase.close();
  }
});
