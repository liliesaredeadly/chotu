import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  todayInIndia,
  validateVoiceDraft,
  validTransactionDate,
} from '../src/features/voice/draft';
import type { Customer } from '@chotu/contracts';

const customer: Customer = {
  id: 'customer-id',
  customerCode: 'RAVI-1',
  name: 'Ravi',
  phone: '+919876543210',
  balancePaise: 1000,
  lastTransactionAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  version: 1,
};
const input = {
  customer,
  kind: 'udhaar',
  amount: '0.29',
  note: 'Rice',
  transactionDate: '2026-11-29',
  multipleTransactions: false,
  needsReview: false,
  reviewed: false,
};
test('voice draft amount uses exact paise and never invents or computes a balance', () => {
  const result = validateVoiceDraft(input, '2026-11-29');
  assert.equal(result.draft?.amountPaise, 29);
  assert.equal('balancePaise' in result.draft!, false);
  for (const amount of ['0', '-1', '1.005', '1e3', '1,000', '1000001'])
    assert.equal(validateVoiceDraft({ ...input, amount }, '2026-11-29').draft, null);
});
test('ambiguous or multiple commands need correction before a single draft may be reviewed', () => {
  assert.equal(
    validateVoiceDraft({ ...input, multipleTransactions: true, reviewed: true }, '2026-11-29')
      .draft,
    null,
  );
  assert.equal(validateVoiceDraft({ ...input, needsReview: true }, '2026-11-29').draft, null);
  assert.ok(
    validateVoiceDraft({ ...input, needsReview: true, reviewed: true }, '2026-11-29').draft,
  );
  assert.equal(validateVoiceDraft({ ...input, customer: null }, '2026-11-29').draft, null);
  assert.equal(validateVoiceDraft({ ...input, kind: 'adjustment' }, '2026-11-29').draft, null);
});
test('date validation is calendar-correct and uses IST at a UTC date boundary', () => {
  assert.equal(todayInIndia(new Date('2026-11-28T23:00:00Z')), '2026-11-29');
  assert.equal(validTransactionDate('2026-02-30', '2026-11-29'), false);
  assert.equal(validTransactionDate('2026-11-30', '2026-11-29'), false);
  assert.equal(validTransactionDate('1999-12-31', '2026-11-29'), false);
  assert.equal(validTransactionDate('2024-02-29', '2026-11-29'), true);
});
