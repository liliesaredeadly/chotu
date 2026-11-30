import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Database } from '../src/db/database.js';
import { migrate } from '../src/db/migrate.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';

const owner = '11111111-1111-4111-8111-111111111111';
const stranger = '22222222-2222-4222-8222-222222222222';

export async function exerciseLedger(database: Database, concurrent = false) {
  await migrate(database);
  await migrate(database);
  const repo = new PostgresLedgerRepository(database);
  const customer = await repo.createCustomer(owner, { name: 'रवि कुमार', phone: '+919876543210' });
  const other = await repo.createCustomer(stranger, {
    name: 'Other shop customer',
    phone: '+919876543211',
  });
  const literal = await repo.createCustomer(owner, {
    name: 'Name %_ literal',
    phone: '+919876543212',
  });
  const page = await repo.listCustomers(owner, { limit: 1, offset: 1 });
  assert.equal(page.total, 2);
  assert.equal(page.items.length, 1);
  const search = await repo.listCustomers(owner, { search: '%_', limit: 20, offset: 0 });
  assert.equal(search.items[0]?.id, literal.id);
  assert.equal(search.total, 1);

  const key = randomUUID();
  const input = {
    customerId: customer.id,
    kind: 'udhaar' as const,
    amountPaise: 10_050,
    note: 'चावल',
  };
  const first = await repo.createEntry(owner, input, key);
  assert.equal(first.replayed, false);
  const retry = await repo.createEntry(owner, input, key);
  assert.equal(retry.replayed, true);
  assert.equal(retry.entry.id, first.entry.id);
  await assert.rejects(() => repo.createEntry(owner, { ...input, amountPaise: 10_051 }, key), {
    code: 'IDEMPOTENCY_CONFLICT',
  });
  await assert.rejects(() => repo.createEntry(stranger, input, randomUUID()), {
    code: 'NOT_FOUND',
  });
  await assert.rejects(
    () => repo.createEntry(owner, { ...input, customerId: other.id }, randomUUID()),
    { code: 'NOT_FOUND' },
  );
  await assert.rejects(
    () =>
      repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'payment', amountPaise: 10_051 },
        randomUUID(),
      ),
    { code: 'INSUFFICIENT_BALANCE' },
  );

  const payment = await repo.createEntry(
    owner,
    { customerId: customer.id, kind: 'payment', amountPaise: 50 },
    randomUUID(),
  );
  assert.equal(payment.entry.amountPaise, 50);
  const overview = await repo.overview(owner);
  assert.deepEqual(overview.summary, {
    outstandingPaise: 10_000,
    todayUdhaarPaise: 10_050,
    receivedThisMonthPaise: 50,
    customerCount: 2,
  });
  assert.equal(overview.recentEntries.length, 2);
  assert.deepEqual((await repo.overview(stranger)).summary, {
    outstandingPaise: 0,
    todayUdhaarPaise: 0,
    receivedThisMonthPaise: 0,
    customerCount: 1,
  });
  const entries = await repo.listEntries(stranger, {
    customerId: customer.id,
    limit: 20,
    offset: 0,
  });
  assert.equal(entries.total, 0);
  assert.deepEqual(entries.items, []);
  await assert.rejects(
    () =>
      database.query('UPDATE ledger_entries SET amount_paise = 1 WHERE id = $1', [first.entry.id]),
    /append-only/,
  );
  await assert.rejects(
    () => database.query('DELETE FROM ledger_entries WHERE id = $1', [first.entry.id]),
    /append-only/,
  );
  await assert.rejects(
    () =>
      database.query(
        `INSERT INTO ledger_entries (id, owner_id, customer_id, kind, amount_paise, idempotency_key)
    VALUES ($1, $2, $3, 'udhaar', 100, $4)`,
        [randomUUID(), stranger, customer.id, randomUUID()],
      ),
    /foreign key/,
  );

  if (concurrent) {
    const results = await Promise.allSettled([
      repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'payment', amountPaise: 7_000 },
        randomUUID(),
      ),
      repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'payment', amountPaise: 7_000 },
        randomUUID(),
      ),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal((await repo.overview(owner)).summary.outstandingPaise, 3_000);
    const retryKey = randomUUID();
    const retries = await Promise.all([
      repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'udhaar', amountPaise: 100 },
        retryKey,
      ),
      repo.createEntry(
        owner,
        { customerId: customer.id, kind: 'udhaar', amountPaise: 100 },
        retryKey,
      ),
    ]);
    assert.equal(retries[0].entry.id, retries[1].entry.id);
    assert.equal(retries.filter((result) => result.replayed).length, 1);

    const phoneRaces = await Promise.allSettled([
      repo.createCustomer(owner, {
        name: 'Concurrent phone A',
        phone: '+919876543214',
        customerCode: 'RACE-PHONE-A',
      }),
      repo.createCustomer(owner, {
        name: 'Concurrent phone B',
        phone: '+919876543214',
        customerCode: 'RACE-PHONE-B',
      }),
    ]);
    assert.equal(phoneRaces.filter((result) => result.status === 'fulfilled').length, 1);
    const rejectedPhone = phoneRaces.find((result) => result.status === 'rejected');
    assert.equal(
      rejectedPhone?.status === 'rejected' && rejectedPhone.reason.code,
      'DUPLICATE_PHONE',
    );
    const codeRaces = await Promise.allSettled([
      repo.createCustomer(owner, {
        name: 'Concurrent code A',
        phone: '+919876543215',
        customerCode: 'RACE-CODE',
      }),
      repo.createCustomer(owner, {
        name: 'Concurrent code B',
        phone: '+919876543216',
        customerCode: 'RACE-CODE',
      }),
    ]);
    assert.equal(codeRaces.filter((result) => result.status === 'fulfilled').length, 1);
    const rejectedCode = codeRaces.find((result) => result.status === 'rejected');
    assert.equal(
      rejectedCode?.status === 'rejected' && rejectedCode.reason.code,
      'DUPLICATE_CUSTOMER_CODE',
    );

    const current = await repo.getCustomer(owner, customer.id);
    const detailRaces = await Promise.allSettled([
      repo.updateCustomer(owner, customer.id, {
        name: 'Edit A',
        phone: current.phone!,
        customerCode: current.customerCode,
        version: current.version,
      }),
      repo.updateCustomer(owner, customer.id, {
        name: 'Edit B',
        phone: current.phone!,
        customerCode: current.customerCode,
        version: current.version,
      }),
    ]);
    assert.equal(detailRaces.filter((result) => result.status === 'fulfilled').length, 1);
    const staleEdit = detailRaces.find((result) => result.status === 'rejected');
    assert.equal(
      staleEdit?.status === 'rejected' && staleEdit.reason.code,
      'CUSTOMER_VERSION_CONFLICT',
    );

    const financial = await repo.createCustomer(owner, {
      name: 'Concurrent financial customer',
      phone: '+919876543217',
    });
    const original = (
      await repo.createEntry(
        owner,
        {
          customerId: financial.id,
          kind: 'udhaar',
          amountPaise: 10_000,
        },
        randomUUID(),
      )
    ).entry;
    const decreases = await Promise.allSettled([
      repo.createEntry(
        owner,
        { customerId: financial.id, kind: 'payment', amountPaise: 6_000 },
        randomUUID(),
      ),
      repo.createEntry(
        owner,
        {
          customerId: financial.id,
          kind: 'adjustment',
          amountPaise: 6_000,
          adjustmentDirection: 'decrease',
          correctsEntryId: original.id,
          note: 'Concurrent correction',
        },
        randomUUID(),
      ),
    ]);
    assert.equal(decreases.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal((await repo.getCustomer(owner, financial.id)).balancePaise, 4_000);
    const posted = decreases.find((result) => result.status === 'fulfilled');
    assert.equal(posted?.status === 'fulfilled' && posted.value.entry.previousBalancePaise, 10_000);
    assert.equal(posted?.status === 'fulfilled' && posted.value.entry.currentBalancePaise, 4_000);
    const loser = decreases.find((result) => result.status === 'rejected');
    assert.equal(loser?.status === 'rejected' && loser.reason.code, 'INSUFFICIENT_BALANCE');

    // The same request-key lock orders a delayed write against explicit reconciliation.
    for (const reconcileFirst of [false, true]) {
      const before = (await repo.getCustomer(owner, financial.id)).balancePaise;
      const key = randomUUID();
      const body = { customerId: financial.id, kind: 'udhaar' as const, amountPaise: 100 };
      let write!: ReturnType<typeof repo.createEntry>;
      let reconcile!: ReturnType<typeof repo.reconcileEntry>;
      if (reconcileFirst) {
        reconcile = repo.reconcileEntry(owner, financial.id, key);
        write = repo.createEntry(owner, body, key);
      } else {
        write = repo.createEntry(owner, body, key);
        reconcile = repo.reconcileEntry(owner, financial.id, key);
      }
      const [posted, resolution] = await Promise.allSettled([write, reconcile]);
      assert.equal(resolution.status, 'fulfilled');
      if (resolution.value.status === 'saved') {
        assert.equal(posted.status, 'fulfilled');
        if (posted.status === 'fulfilled')
          assert.deepEqual(resolution.value.entry, posted.value.entry);
        assert.equal((await repo.getCustomer(owner, financial.id)).balancePaise, before + 100);
      } else {
        assert.equal(posted.status, 'rejected');
        assert.equal(posted.status === 'rejected' && posted.reason.code, 'REQUEST_RETIRED');
        assert.equal((await repo.getCustomer(owner, financial.id)).balancePaise, before);
      }
    }
  }
}
