import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Customer } from '@chotu/contracts';
import { AssistantService } from '../src/modules/assistant/service.js';
import type { AssistantProvider } from '../src/modules/assistant/provider.js';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import type { LedgerRepository } from '../src/modules/ledger/repository.js';
import { PostgresLedgerRepository } from '../src/modules/ledger/repository.js';
import { embeddedDatabase } from './database-helper.js';
import { migrate } from '../src/db/migrate.js';

const owner = '11111111-1111-4111-8111-111111111111';
const customer: Customer = {
  id: '22222222-2222-4222-8222-222222222222',
  customerCode: 'RAMESH',
  name: 'Ramesh',
  phone: '+919876543210',
  balancePaise: 90000,
  lastTransactionAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  version: 1,
};
const extracted = {
  customerName: 'Ramesh',
  kind: 'udhaar',
  amountRupees: '500.29',
  description: 'Rice',
  transactionDate: '2026-01-01',
  language: 'hinglish',
  confidence: 0.95,
  multipleTransactions: false,
};
function provider(value: unknown = extracted): AssistantProvider {
  return {
    configured: true,
    extract: async () => value,
    transcribe: async () => ({ text: 'रमेश को पाँच सौ रुपये का सामान दिया', language: 'hi' }),
  };
}

test('understanding only queries verified owner customers and produces an exact decimal draft', async () => {
  let seenOwner = '';
  const service = new AssistantService(
    {
      listCustomers: async (id) => {
        seenOwner = id;
        return { items: [customer], total: 1, limit: 21, offset: 0 };
      },
      getCustomer: async () => customer,
    },
    provider(),
    () => '2026-11-29',
  );
  const result = await service.understand(owner, {
    transcript: 'Ramesh ko 500.29 rupaye ka samaan udhaar diya',
    language: 'hinglish',
  });
  assert.equal(seenOwner, owner);
  assert.equal(result.status, 'ready');
  assert.equal(result.draft?.amountPaise, 50029);
  assert.equal(result.draft?.customerId, customer.id);
  assert.equal(result.customer?.id, customer.id);
  assert.deepEqual(result.issues, []);
});

test('ambiguous, unknown, incorrect amounts, low confidence and multiple commands need clarification', async () => {
  for (const [value, matches, total, issue] of [
    [
      extracted,
      [customer, { ...customer, id: '33333333-3333-4333-8333-333333333333' }],
      2,
      'customer_ambiguous',
    ],
    [extracted, [], 0, 'customer_not_found'],
    [{ ...extracted, amountRupees: '0.001' }, [customer], 1, 'amount_invalid'],
    [{ ...extracted, amountRupees: '-500' }, [customer], 1, 'amount_invalid'],
    [{ ...extracted, confidence: 0.3 }, [customer], 1, 'low_confidence'],
    [{ ...extracted, multipleTransactions: true }, [customer], 1, 'multiple_transactions'],
    [{ ...extracted, transactionDate: '2026-02-30' }, [customer], 1, 'date_invalid'],
    [{ ...extracted, transactionDate: '2027-01-01' }, [customer], 1, 'date_invalid'],
    [extracted, [customer], 40, 'customer_ambiguous'],
  ] as const) {
    const service = new AssistantService(
      {
        listCustomers: async () => ({ items: [...matches], total, limit: 21, offset: 0 }),
        getCustomer: async () => customer,
      },
      provider(value),
      () => '2026-11-29',
    );
    const result = await service.understand(owner, {
      transcript: 'A spoken command',
      language: 'en',
    });
    assert.equal(result.status, 'clarification_required');
    assert.equal(result.draft, null);
    assert.ok(result.issues.includes(issue));
  }
});

test('model output cannot inject ownership, adjustments or extra financial fields', async () => {
  for (const value of [
    { ...extracted, kind: 'adjustment' },
    { ...extracted, ownerId: owner },
    { ...extracted, confidence: 2 },
    { ...extracted, amountRupees: 500 },
  ]) {
    const service = new AssistantService(
      {
        listCustomers: async () => {
          throw Error('must not query');
        },
        getCustomer: async () => customer,
      },
      provider(value),
    );
    await assert.rejects(
      () => service.understand(owner, { transcript: 'command', language: 'en' }),
      { code: 'AI_RESPONSE_INVALID' },
    );
  }
});

test('understanding matches the real owner database and never writes a financial entry', async () => {
  const database = await embeddedDatabase();
  try {
    await migrate(database);
    const repository = new PostgresLedgerRepository(database);
    const owned = await repository.createCustomer(owner, { name: 'Ramesh', phone: '9876543210' });
    await repository.createCustomer('33333333-3333-4333-8333-333333333333', {
      name: 'Ramesh',
      phone: '9876543210',
    });
    const service = new AssistantService(repository, provider());
    const understood = await service.understand(owner, {
      transcript: 'Ramesh ko 500.29 ka udhaar',
      language: 'hinglish',
    });
    assert.equal(understood.customer?.id, owned.id);
    assert.equal(understood.candidates.length, 1);
    const entries = await repository.listEntries(owner, { limit: 20, offset: 0 });
    assert.equal(entries.total, 0);
    for (const [name, language, phone] of [
      ['रमेश', 'hi', '9876543211'],
      ['রমেশ', 'bn', '9876543212'],
    ] as const) {
      const localized = await repository.createCustomer(owner, { name, phone });
      const localizedService = new AssistantService(
        repository,
        provider({ ...extracted, customerName: name, language }),
      );
      const result = await localizedService.understand(owner, {
        transcript: `${name} 500.29`,
        language,
      });
      assert.equal(result.status, 'ready');
      assert.equal(result.customer?.id, localized.id);
      assert.equal(result.extraction.language, language);
    }
  } finally {
    await database.end();
  }
});

test('understanding finds exact customer names across normalized whitespace and Unicode forms', async () => {
  const database = await embeddedDatabase();
  try {
    await migrate(database);
    const repository = new PostgresLedgerRepository(database);
    for (const [storedName, spokenName, phone] of [
      ['Ramesh  Kumar', 'Ramesh Kumar', '9876543210'],
      ['Ａmit', 'Amit', '9876543211'],
    ] as const) {
      const owned = await repository.createCustomer(owner, { name: storedName, phone });
      await repository.createCustomer('33333333-3333-4333-8333-333333333333', {
        name: spokenName,
        phone,
      });
      const service = new AssistantService(
        repository,
        provider({ ...extracted, customerName: spokenName }),
      );
      const result = await service.understand(owner, {
        transcript: `${spokenName} paid 500.29`,
        language: 'en',
      });
      assert.equal(result.status, 'ready', storedName);
      assert.equal(result.customer?.id, owned.id);
      assert.equal(result.candidates.length, 1);
      assert.equal(result.customer?.name, storedName, 'the stored name is preserved');
    }
  } finally {
    await database.end();
  }
});

test('assistant endpoints fail closed and keep binary audio limits scoped', async () => {
  let calls = 0;
  const repository = {
    listCustomers: async () => ({ items: [customer], total: 1, limit: 21, offset: 0 }),
    getCustomer: async () => customer,
  } as unknown as LedgerRepository;
  const app = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository,
    verifyToken: async () => ({ id: owner }),
    assistantProvider: {
      ...provider(),
      transcribe: async (audio, mime, language) => {
        calls++;
        assert.equal(mime, 'audio/webm');
        assert.ok(audio.byteLength);
        return { text: 'Ramesh ko udhaar diya', language };
      },
    },
  });
  try {
    const headers = { authorization: 'Bearer valid-token' };
    assert.equal((await app.inject('/v1/assistant/status')).statusCode, 401);
    const audio = await app.inject({
      method: 'POST',
      url: '/v1/assistant/transcribe?language=hi',
      headers: { ...headers, 'content-type': 'audio/webm;codecs=opus' },
      payload: Buffer.from('test audio'),
    });
    assert.equal(audio.statusCode, 200);
    assert.equal(audio.json().language, 'hi');
    assert.equal(calls, 1);
    const large = await app.inject({
      method: 'POST',
      url: '/v1/assistant/transcribe?language=en',
      headers: { ...headers, 'content-type': 'audio/webm' },
      payload: Buffer.alloc(4 * 1024 * 1024 + 1),
    });
    assert.equal(large.statusCode, 413);
    const customerBody = await app.inject({
      method: 'POST',
      url: '/v1/customers',
      headers,
      payload: { name: 'x'.repeat(20_000), phone: '9876543210' },
    });
    assert.equal(customerBody.statusCode, 413);
    assert.equal(calls, 1);
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/assistant/transcribe',
          headers: { ...headers, 'content-type': 'application/json' },
          payload: {},
        })
      ).statusCode,
      400,
    );
  } finally {
    await app.close();
  }
  const missing = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository,
    verifyToken: async () => ({ id: owner }),
  });
  try {
    const result = await missing.inject({
      method: 'POST',
      url: '/v1/assistant/understand',
      headers: { authorization: 'Bearer valid-token' },
      payload: { transcript: 'Ramesh', language: 'en' },
    });
    assert.equal(result.statusCode, 503);
    assert.equal(result.json().error.code, 'AI_NOT_CONFIGURED');
  } finally {
    await missing.close();
  }
});

test('assistant limits charge the verified owner rather than grouping every shop behind the proxy', async () => {
  const repository = {
    listCustomers: async () => ({ items: [customer], total: 1, limit: 21, offset: 0 }),
    getCustomer: async () => customer,
  } as unknown as LedgerRepository;
  const app = buildApp({
    config: readConfig({ SUPABASE_URL: 'https://example.supabase.co', LOG_LEVEL: 'silent' }),
    repository,
    verifyToken: async (token) => ({
      id: token === 'other' ? '33333333-3333-4333-8333-333333333333' : owner,
    }),
    assistantProvider: provider(),
  });
  try {
    for (let i = 0; i < 20; i++)
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/v1/assistant/understand',
            headers: { authorization: 'Bearer owner' },
            payload: { transcript: 'Ramesh ko udhaar', language: 'hi' },
          })
        ).statusCode,
        200,
      );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/assistant/understand',
          headers: { authorization: 'Bearer owner' },
          payload: { transcript: 'Ramesh ko udhaar', language: 'hi' },
        })
      ).statusCode,
      429,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/assistant/understand',
          headers: { authorization: 'Bearer other' },
          payload: { transcript: 'Ramesh ko udhaar', language: 'hi' },
        })
      ).statusCode,
      200,
    );
  } finally {
    await app.close();
  }
});
