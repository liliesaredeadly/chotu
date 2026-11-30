import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customerPageOffset } from '../src/features/customers/pagination';

test('an edited-out last search result returns to the last available customer page', () => {
  assert.equal(customerPageOffset(20, 20), 0);
  assert.equal(customerPageOffset(40, 40), 20);
});

test('an offset retained across shops recovers for smaller and empty customer lists', () => {
  assert.equal(customerPageOffset(80, 3), 0);
  assert.equal(customerPageOffset(20, 0), 0);
});

test('valid customer pages keep their current position', () => {
  assert.equal(customerPageOffset(20, 21), 20);
  assert.equal(customerPageOffset(20, 50), 20);
  assert.equal(customerPageOffset(0, 0), 0);
});
