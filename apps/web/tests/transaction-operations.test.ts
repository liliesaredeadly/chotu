import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  operationKey,
  acknowledgeOperation,
  retainOperationOutcome,
  operationIsUnresolved,
} from '../src/features/ledger/pending-operations';
import { ApiError } from '../src/lib/api';
import { isValidTransactionDate } from '../src/lib/transaction-date';

test('an uncertain transaction keeps its retry identity across form remounts and key order', () => {
  const draft = { customerId: 'customer', kind: 'udhaar' as const, amountPaise: 29, note: 'rice' };
  const first = operationKey('shop-a', draft);
  assert.equal(
    operationKey('shop-a', {
      note: 'rice',
      amountPaise: 29,
      kind: 'udhaar',
      customerId: 'customer',
    }),
    first,
  );
  const secondShop = operationKey('shop-b', draft);
  assert.notEqual(secondShop, first);
  acknowledgeOperation('shop-a', draft, first);
  const next = operationKey('shop-a', draft);
  assert.notEqual(next, first);
  acknowledgeOperation('shop-a', draft, next);
  acknowledgeOperation('shop-b', draft, secondShop);
});
test('client financial dates reject nonexistent and future days', () => {
  assert.equal(isValidTransactionDate('2024-02-29'), true);
  for (const value of ['2024-02-30', '1999-12-31', '3000-01-01', '2026-2-01', ''])
    assert.equal(isValidTransactionDate(value), false, value);
});
test('uncertainty survives later definite failures and remounts until a receipt is acknowledged', () => {
  const draft = { customerId: 'uncertain', kind: 'payment' as const, amountPaise: 100 };
  const key = operationKey('shop-c', draft);
  assert.equal(
    retainOperationOutcome('shop-c', draft, new ApiError('NETWORK_UNCERTAIN', 504), key),
    true,
  );
  assert.equal(
    retainOperationOutcome('shop-c', draft, new ApiError('UNAUTHORIZED', 401), key),
    true,
  );
  assert.equal(operationIsUnresolved('shop-c', draft), true);
  acknowledgeOperation('shop-c', draft, key);
  assert.equal(operationIsUnresolved('shop-c', draft), false);
});

test('a late response from an older identical transaction cannot clear or freeze its successor', () => {
  const draft = { customerId: 'late-response', kind: 'udhaar' as const, amountPaise: 100 };
  const originalKey = operationKey('shop-d', draft);
  acknowledgeOperation('shop-d', draft, originalKey);
  const nextKey = operationKey('shop-d', draft);
  acknowledgeOperation('shop-d', draft, originalKey);
  assert.equal(operationKey('shop-d', draft), nextKey);
  retainOperationOutcome('shop-d', draft, new ApiError('NETWORK_UNCERTAIN', 504), originalKey);
  assert.equal(operationIsUnresolved('shop-d', draft), false);
  retainOperationOutcome('shop-d', draft, new ApiError('NETWORK_UNCERTAIN', 504), nextKey);
  acknowledgeOperation('shop-d', draft, originalKey);
  assert.equal(operationIsUnresolved('shop-d', draft), true);
  assert.equal(operationKey('shop-d', draft), nextKey);
  acknowledgeOperation('shop-d', draft, nextKey);
});
