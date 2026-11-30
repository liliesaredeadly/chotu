import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { embeddedDatabase } from './database-helper.js';
import { migrate } from '../src/db/migrate.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';
import { todayIstDate } from '../src/modules/ledger/dates.js';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';

const owner = '11111111-1111-4111-8111-111111111111';
const otherOwner = '22222222-2222-4222-8222-222222222222';

test('dashboard reads distinguish today purchases from payments, corrections and historical transactions', async () => {
  const database = await embeddedDatabase();
  try {
    await migrate(database);
    const repository = new PostgresLedgerRepository(database);
    const customer = await repository.createCustomer(owner, {
      name: 'Ravi',
      phone: '+919876543210',
    });
    assert.equal(customer.lastTransactionAt, null);
    const today = todayIstDate();
    const previousDay = new Date(`${today}T00:00:00Z`);
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const purchase = (
      await repository.createEntry(
        owner,
        { customerId: customer.id, kind: 'udhaar', amountPaise: 12529, transactionDate: today },
        randomUUID(),
      )
    ).entry;
    await repository.createEntry(
      owner,
      { customerId: customer.id, kind: 'payment', amountPaise: 2500, transactionDate: today },
      randomUUID(),
    );
    await repository.createEntry(
      owner,
      {
        customerId: customer.id,
        kind: 'udhaar',
        amountPaise: 10000,
        transactionDate: previousDay.toISOString().slice(0, 10),
      },
      randomUUID(),
    );
    const adjustment = (
      await repository.createEntry(
        owner,
        {
          customerId: customer.id,
          kind: 'adjustment',
          amountPaise: 29,
          adjustmentDirection: 'decrease',
          correctsEntryId: purchase.id,
          note: 'Correct price',
          transactionDate: today,
        },
        randomUUID(),
      )
    ).entry;
    const foreign = await repository.createCustomer(otherOwner, {
      name: 'Other shop Ravi',
      phone: '+919876543210',
    });
    await repository.createEntry(
      otherOwner,
      { customerId: foreign.id, kind: 'udhaar', amountPaise: 99999 },
      randomUUID(),
    );
    const legacy = await repository.createCustomer(owner, {
      name: 'Legacy date',
      phone: '+919876543213',
    });
    // Midnight IST is the previous UTC day: legacy rows must use the same business calendar.
    await database.query(
      `INSERT INTO ledger_entries (id, owner_id, customer_id, kind, amount_paise, idempotency_key, created_at)
      VALUES ($1, $2, $3, 'udhaar', 73, $4, date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')`,
      [randomUUID(), owner, legacy.id, randomUUID()],
    );

    assert.deepEqual((await repository.overview(owner)).summary, {
      outstandingPaise: 20073,
      todayUdhaarPaise: 12602,
      receivedThisMonthPaise: 2500,
      customerCount: 2,
    });
    assert.equal(
      (await repository.getCustomer(owner, customer.id)).lastTransactionAt,
      adjustment.createdAt,
    );
    assert.equal(
      (await repository.listCustomers(owner, { limit: 20, offset: 0 })).items.find(
        (item) => item.id === customer.id,
      )?.lastTransactionAt,
      adjustment.createdAt,
    );
    const changed = await repository.updateCustomer(owner, customer.id, {
      name: 'Ravi Kumar',
      phone: customer.phone!,
      customerCode: customer.customerCode,
      version: customer.version,
    });
    assert.equal(changed.lastTransactionAt, adjustment.createdAt);
    assert.equal(changed.balancePaise, 20000);
    const noActivity = await repository.createCustomer(owner, {
      name: 'New customer',
      phone: '+919876543211',
    });
    const editedEmpty = await repository.updateCustomer(owner, noActivity.id, {
      name: 'New customer edited',
      phone: noActivity.phone!,
      customerCode: noActivity.customerCode,
      version: noActivity.version,
    });
    assert.equal(editedEmpty.lastTransactionAt, null);
  } finally {
    await database.end();
  }
});

test('customer balance filters apply to the full owned search before counting and pagination', async () => {
  const database = await embeddedDatabase();
  await migrate(database);
  const repository = new PostgresLedgerRepository(database);
  const app = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository,
    verifyToken: async (token) => ({ id: token === 'other' ? otherOwner : owner }),
  });
  const headers = { authorization: 'Bearer owner' };
  try {
    const owing = await repository.createCustomer(owner, {
      name: 'Ravi owing',
      phone: '+919876543210',
    });
    const paid = await repository.createCustomer(owner, {
      name: 'Ravi paid',
      phone: '+919876543211',
    });
    const unused = await repository.createCustomer(owner, {
      name: 'Unused',
      phone: '+919876543212',
    });
    const foreign = await repository.createCustomer(otherOwner, {
      name: 'Foreign owing',
      phone: '+919876543210',
    });
    for (const customer of [owing, paid])
      await repository.createEntry(
        owner,
        { customerId: customer.id, kind: 'udhaar', amountPaise: 5000 },
        randomUUID(),
      );
    const payment = (
      await repository.createEntry(
        owner,
        { customerId: paid.id, kind: 'payment', amountPaise: 5000 },
        randomUUID(),
      )
    ).entry;
    await repository.createEntry(
      otherOwner,
      { customerId: foreign.id, kind: 'udhaar', amountPaise: 10000 },
      randomUUID(),
    );

    const outstanding = await app.inject({
      url: '/v1/customers?balance=outstanding&limit=1',
      headers,
    });
    assert.equal(outstanding.statusCode, 200);
    assert.equal(outstanding.json().total, 1);
    assert.equal(outstanding.json().items[0].id, owing.id);
    const settled = await app.inject({
      url: '/v1/customers?balance=settled&limit=1&offset=1',
      headers,
    });
    assert.equal(settled.statusCode, 200);
    assert.equal(settled.json().total, 2);
    assert.equal(settled.json().items.length, 1);
    assert.ok([paid.id, unused.id].includes(settled.json().items[0].id));
    const searched = await app.inject({
      url: '/v1/customers?search=Ravi&balance=settled',
      headers,
    });
    assert.equal(searched.json().total, 1);
    assert.equal(searched.json().items[0].id, paid.id);
    assert.equal(searched.json().items[0].lastTransactionAt, payment.createdAt);
    const all = await app.inject({ url: '/v1/customers?balance=all', headers });
    assert.equal(all.json().total, 3);
    assert.equal((await app.inject({ url: '/v1/customers', headers })).json().total, 3);
    const wrongOwner = await app.inject({
      url: '/v1/customers?balance=outstanding',
      headers: { authorization: 'Bearer other' },
    });
    assert.equal(wrongOwner.json().total, 1);
    assert.equal(wrongOwner.json().items[0].id, foreign.id);
    assert.equal(
      (await app.inject({ url: '/v1/customers?balance=negative', headers })).statusCode,
      400,
    );
    assert.equal(
      (await app.inject({ url: '/v1/customers?balance=settled&balance=outstanding', headers }))
        .statusCode,
      400,
    );

    await repository.createEntry(
      owner,
      { customerId: owing.id, kind: 'payment', amountPaise: 5000 },
      randomUUID(),
    );
    assert.equal(
      (await app.inject({ url: '/v1/customers?balance=outstanding', headers })).json().total,
      0,
    );
    assert.equal(
      (await app.inject({ url: '/v1/customers?balance=settled', headers })).json().total,
      3,
    );
  } finally {
    await app.close();
    await database.end();
  }
});
