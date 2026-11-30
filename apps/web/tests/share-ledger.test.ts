import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Customer, LedgerEntry, Page } from '@chotu/contracts';
import { dictionaries } from '../src/lib/i18n';
import { ledgerMessage, whatsAppLedgerUrl } from '../src/features/customers/share-ledger';

const customer: Customer = {
  id: '11111111-1111-4111-8111-111111111111',
  customerCode: 'RAVI-1',
  name: 'रवि कुमार',
  phone: '+919876543210',
  balancePaise: 99929,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  version: 1,
  lastTransactionAt: '2026-11-29T10:00:00.000Z',
};
const entry: LedgerEntry = {
  id: '22222222-2222-4222-8222-222222222222',
  customerId: customer.id,
  customerName: customer.name,
  kind: 'udhaar',
  amountPaise: 100,
  note: 'चावल',
  createdAt: '2026-11-29T10:00:00.000Z',
  transactionDate: '2026-11-29',
  adjustmentDirection: null,
  correctsEntryId: null,
  previousBalancePaise: 99829,
  currentBalancePaise: 99929,
  balanceChangePaise: 100,
};

test('WhatsApp composer uses the canonical contact and URL-encodes the exact reviewed message', () => {
  const message = 'रवि & CHOTU\n₹999.29? सही हिसाब';
  const url = new URL(whatsAppLedgerUrl('98765 43210', message)!);
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/919876543210');
  assert.equal(url.searchParams.get('text'), message);
  assert.equal([...url.searchParams].length, 1);
  for (const phone of [null, '', 'javascript:alert(1)', '+12025550123', '12345'])
    assert.equal(whatsAppLedgerUrl(phone, message), null);
});

test('bounded shared history labels its range and preserves the authoritative account balance', () => {
  const page: Page<LedgerEntry> = {
    items: Array.from({ length: 25 }, () => entry),
    total: 105,
    limit: 100,
    offset: 0,
  };
  const text = ledgerMessage(customer, page, '2026-11-29T10:01:00.000Z', 'en', dictionaries.en);
  assert.match(text, /Outstanding balance: ₹999\.29/);
  assert.match(text, /Showing 20 of 105 entries/);
  assert.equal(text.split('\n').filter((line) => line.startsWith('2026-11-29 ·')).length, 20);
  assert.ok(!text.includes('₹25'));
});

test('shared statements distinguish payment and auditable correction amounts in Hindi', () => {
  const page: Page<LedgerEntry> = {
    items: [
      { ...entry, kind: 'payment', amountPaise: 29, balanceChangePaise: -29, note: null },
      {
        ...entry,
        kind: 'adjustment',
        amountPaise: 100,
        balanceChangePaise: -100,
        adjustmentDirection: 'decrease',
        correctsEntryId: entry.id,
        note: 'जाँच के बाद सुधार',
      },
    ],
    total: 2,
    limit: 20,
    offset: 0,
  };
  const text = ledgerMessage(customer, page, '2026-01-31T20:00:00.000Z', 'hi', dictionaries.hi);
  assert.ok(text.includes(dictionaries.hi.payment));
  assert.ok(text.includes(dictionaries.hi.adjustment));
  assert.ok(text.includes('−₹0.29'));
  assert.ok(text.includes('−₹1'));
  assert.ok(text.includes('IST'));
});
