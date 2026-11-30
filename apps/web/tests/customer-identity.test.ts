import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeIndianMobile, CUSTOMER_CODE_PATTERN } from '@chotu/contracts';

test('equivalent Indian contact formats share the same duplicate identity', () => {
  for (const phone of ['9876543210', '+91 98765 43210', '91-98765-43210', '(+91) 9876543210']) {
    assert.equal(normalizeIndianMobile(phone), '+919876543210');
  }
  for (const phone of ['', '09876543210', '+19876543210', '5876543210', '9876543210abc']) {
    assert.equal(normalizeIndianMobile(phone), null);
  }
});

test('shop customer codes accept bounded local identifiers without permitting wildcards', () => {
  for (const code of ['RAVI-12', 'C-9ABC', '7'])
    assert.equal(CUSTOMER_CODE_PATTERN.test(code), true);
  for (const code of ['', '-RAVI', 'RAVI%', 'RAVI_1', 'A'.repeat(33)])
    assert.equal(CUSTOMER_CODE_PATTERN.test(code), false);
});
