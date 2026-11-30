import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { embeddedDatabase } from './database-helper.js';
import { migrate } from '../src/db/migrate.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

test('financial receipts preserve atomic balances across purchases, partial/full payments and retries', async () => {
  const database = await embeddedDatabase();
  try {
    await migrate(database);
    const repo = new PostgresLedgerRepository(database);
    const customer = await repo.createCustomer(owner, {
      name: 'Financial customer',
      phone: '+919876543210',
    });
    const purchaseKey = randomUUID();
    const purchase = (
      await repo.createEntry(
        owner,
        {
          customerId: customer.id,
          kind: 'udhaar',
          amountPaise: 50029,
          transactionDate: '2025-01-01',
          note: 'rice',
        },
        purchaseKey,
      )
    ).entry;
    assert.equal(purchase.previousBalancePaise, 0);
    assert.equal(purchase.currentBalancePaise, 50029);
    assert.equal(purchase.balanceChangePaise, 50029);
    assert.equal(purchase.transactionDate, '2025-01-01');
    await assert.rejects(
      () =>
        repo.createEntry(
          owner,
          {
            customerId: customer.id,
            kind: 'udhaar',
            amountPaise: 50029,
            note: 'rice',
          },
          purchaseKey,
        ),
      { code: 'IDEMPOTENCY_CONFLICT' },
    );
    const key = randomUUID();
    const body = { customerId: customer.id, kind: 'payment' as const, amountPaise: 20029 };
    const payment = await repo.createEntry(owner, body, key);
    assert.equal(payment.entry.previousBalancePaise, 50029);
    assert.equal(payment.entry.currentBalancePaise, 30000);
    assert.equal(payment.entry.balanceChangePaise, -20029);
    assert.deepEqual(
      (await repo.createEntry(owner, { ...body, customerId: customer.id.toUpperCase() }, key))
        .entry,
      payment.entry,
      'equivalent UUID case must retain the same payment receipt',
    );
    await assert.rejects(
      () =>
        repo.createEntry(
          owner,
          {
            ...body,
            transactionDate: payment.entry.transactionDate,
          },
          key,
        ),
      { code: 'IDEMPOTENCY_CONFLICT' },
    );
    await repo.createEntry(
      owner,
      { customerId: customer.id, kind: 'udhaar', amountPaise: 10000 },
      randomUUID(),
    );
    await repo.updateCustomer(owner, customer.id, {
      name: 'Renamed customer',
      phone: customer.phone!,
      customerCode: customer.customerCode,
      version: customer.version,
    });
    const replay = await repo.createEntry(owner, body, key);
    assert.deepEqual(
      replay.entry,
      payment.entry,
      'a replay must return the original receipt, not a new current balance',
    );
    assert.equal(replay.replayed, true);
    await assert.rejects(
      () => repo.createEntry(owner, { ...body, transactionDate: '2025-01-02' }, key),
      { code: 'IDEMPOTENCY_CONFLICT' },
    );
    const full = (
      await repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'payment', amountPaise: 40000 },
        randomUUID(),
      )
    ).entry;
    assert.equal(full.currentBalancePaise, 0);
    assert.equal((await repo.getCustomer(owner, customer.id)).balancePaise, 0);
    assert.deepEqual(await repo.getEntry(owner, payment.entry.id), payment.entry);
    await assert.rejects(() => repo.getEntry(other, payment.entry.id), { code: 'NOT_FOUND' });
    await assert.rejects(() => repo.createEntry(owner, { ...body, amountPaise: 1 }, randomUUID()), {
      code: 'INSUFFICIENT_BALANCE',
    });
  } finally {
    await database.end();
  }
});

test('auditable adjustments link owned entries and all balances include their signed deltas', async () => {
  const database = await embeddedDatabase();
  try {
    await migrate(database);
    const repo = new PostgresLedgerRepository(database);
    const customer = await repo.createCustomer(owner, {
      name: 'Correction customer',
      phone: '+919876543210',
    });
    const stranger = await repo.createCustomer(other, {
      name: 'Other shop',
      phone: '+919876543210',
    });
    const foreignEntry = (
      await repo.createEntry(
        other,
        { customerId: stranger.id, kind: 'udhaar', amountPaise: 100 },
        randomUUID(),
      )
    ).entry;
    const original = (
      await repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'udhaar', amountPaise: 10000 },
        randomUUID(),
      )
    ).entry;
    const correction = {
      customerId: customer.id,
      kind: 'adjustment' as const,
      amountPaise: 1000,
      adjustmentDirection: 'decrease' as const,
      correctsEntryId: original.id,
      note: 'Original amount was too high',
    };
    const key = randomUUID();
    const first = await repo.createEntry(owner, correction, key);
    assert.equal(first.entry.previousBalancePaise, 10000);
    assert.equal(first.entry.currentBalancePaise, 9000);
    assert.equal(first.entry.balanceChangePaise, -1000);
    assert.equal(first.entry.correctsEntryId, original.id);
    assert.deepEqual((await repo.createEntry(owner, correction, key)).entry, first.entry);
    assert.deepEqual(
      (
        await repo.createEntry(
          owner,
          {
            ...correction,
            customerId: customer.id.toUpperCase(),
            correctsEntryId: original.id.toUpperCase(),
          },
          key,
        )
      ).entry,
      first.entry,
      'equivalent customer and correction UUID case must replay the original receipt',
    );
    const increase = (
      await repo.createEntry(
        owner,
        {
          ...correction,
          amountPaise: 500,
          adjustmentDirection: 'increase',
          note: 'Item omitted from original',
        },
        randomUUID(),
      )
    ).entry;
    assert.equal(increase.currentBalancePaise, 9500);
    assert.equal((await repo.getCustomer(owner, customer.id)).balancePaise, 9500);
    assert.equal(
      (await repo.listCustomers(owner, { limit: 20, offset: 0 })).items[0]!.balancePaise,
      9500,
    );
    assert.equal((await repo.overview(owner)).summary.outstandingPaise, 9500);
    assert.equal((await repo.overview(owner)).summary.receivedThisMonthPaise, 0);
    assert.equal(
      (await repo.listEntries(owner, { limit: 20, offset: 0, kind: 'adjustment' })).total,
      2,
    );
    await assert.rejects(
      () => repo.createEntry(owner, { ...correction, amountPaise: 9501 }, randomUUID()),
      { code: 'INSUFFICIENT_BALANCE' },
    );
    await assert.rejects(
      () =>
        repo.createEntry(owner, { ...correction, correctsEntryId: foreignEntry.id }, randomUUID()),
      { code: 'NOT_FOUND' },
    );
    assert.deepEqual(
      await repo.getEntry(owner, original.id),
      original,
      'correction cannot rewrite the original record',
    );
    await assert.rejects(
      () =>
        database.query('UPDATE ledger_entries SET amount_paise = 1 WHERE id = $1', [original.id]),
      /append-only/,
    );
    await assert.rejects(
      () => database.query('DELETE FROM ledger_entries WHERE id = $1', [first.entry.id]),
      /append-only/,
    );
  } finally {
    await database.end();
  }
});

test('financial HTTP validation rejects incorrect amounts, invalid dates and incomplete corrections', async () => {
  const database = await embeddedDatabase();
  await migrate(database);
  const repo = new PostgresLedgerRepository(database);
  const customer = await repo.createCustomer(owner, {
    name: 'API customer',
    phone: '+919876543210',
  });
  const app = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository: repo,
    verifyToken: async () => ({ id: owner }),
  });
  const headers = { authorization: 'Bearer token', 'idempotency-key': randomUUID() };
  try {
    for (const payload of [
      { customerId: customer.id, kind: 'udhaar', amountPaise: 0 },
      { customerId: customer.id, kind: 'payment', amountPaise: 1.2 },
      { customerId: customer.id, kind: 'udhaar', amountPaise: 100000001 },
      { customerId: customer.id, kind: 'udhaar', amountPaise: 100, transactionDate: '2025-02-30' },
      { customerId: customer.id, kind: 'udhaar', amountPaise: 100, transactionDate: '2999-01-01' },
      { customerId: customer.id, kind: 'adjustment', amountPaise: 100, note: 'reason' },
      {
        customerId: customer.id,
        kind: 'udhaar',
        amountPaise: 100,
        adjustmentDirection: 'increase',
      },
      { customerId: customer.id, kind: 'udhaar', amountPaise: 100, currentBalancePaise: 0 },
    ]) {
      const response = await app.inject({ method: 'POST', url: '/v1/entries', headers, payload });
      assert.equal(response.statusCode, 400, JSON.stringify(payload));
    }
    const response = await app.inject({
      method: 'POST',
      url: '/v1/entries',
      headers,
      payload: {
        customerId: customer.id,
        kind: 'udhaar',
        amountPaise: 10029,
        transactionDate: '2024-02-29',
      },
    });
    assert.equal(response.statusCode, 201);
    const receipt = await app.inject({ url: `/v1/entries/${response.json().id}`, headers });
    assert.equal(receipt.statusCode, 200);
    assert.equal(receipt.json().currentBalancePaise, 10029);
    const corrected = await app.inject({
      method: 'POST',
      url: '/v1/entries',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: {
        customerId: customer.id,
        kind: 'adjustment',
        amountPaise: 29,
        adjustmentDirection: 'decrease',
        correctsEntryId: response.json().id,
        note: 'Remove incorrect paise',
      },
    });
    assert.equal(corrected.statusCode, 201);
    assert.equal(corrected.json().currentBalancePaise, 10000);
  } finally {
    await app.close();
    await database.end();
  }
});

test('migration003 preserves original entries and does not invent historical balance snapshots', async () => {
  const database = await embeddedDatabase();
  try {
    await database.query(
      'CREATE TABLE schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    for (const name of ['001_initial_ledger.sql', '002_customer_management.sql']) {
      const sql = await readFile(new URL(`../migrations/${name}`, import.meta.url), 'utf8');
      await database.query(sql);
      await database.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1,$2)', [
        name,
        createHash('sha256').update(sql).digest('hex'),
      ]);
    }
    const customerId = randomUUID();
    const entryId = randomUUID();
    await database.query(
      'INSERT INTO customers (id, owner_id, name, phone, customer_code) VALUES ($1,$2,$3,$4,$5)',
      [customerId, owner, 'Legacy', '+919876543210', 'LEGACY'],
    );
    await database.query(
      "INSERT INTO ledger_entries (id, owner_id, customer_id, kind, amount_paise, idempotency_key, created_at) VALUES ($1,$2,$3,'udhaar',1029,$4,'2020-01-01T23:30:00Z')",
      [entryId, owner, customerId, randomUUID()],
    );
    await migrate(database);
    const repo = new PostgresLedgerRepository(database);
    const entry = await repo.getEntry(owner, entryId);
    assert.equal(entry.createdAt, '2020-01-01T23:30:00.000Z');
    assert.equal(entry.transactionDate, '2020-01-02');
    assert.equal(entry.previousBalancePaise, null);
    assert.equal(entry.currentBalancePaise, null);
    assert.equal((await repo.getCustomer(owner, customerId)).balancePaise, 1029);
    assert.equal(await repo.ready(), true);
  } finally {
    await database.end();
  }
});
