import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../src/lib/api';
import { isIndianMobile, writeError } from '../src/lib/form-errors';
import { dictionaries } from '../src/lib/i18n';

test('mobile validation accepts Indian mobile formats only', () => {
  assert.equal(isIndianMobile('9876543210'), true);
  assert.equal(isIndianMobile('+919876543210'), true);
  assert.equal(isIndianMobile(' 9876543210 '), true);
  assert.equal(isIndianMobile('91 98765-43210'), true);
  for (const value of ['1234567890', '987654321', '+19876543210']) {
    assert.equal(isIndianMobile(value), false, value);
  }
});

test('duplicate contact and customer codes identify the shop-scoped correction', () => {
  for (const copy of [dictionaries.en, dictionaries.hi]) {
    assert.equal(
      writeError(new ApiError('DUPLICATE_PHONE', 409), copy, 'customer'),
      copy.duplicatePhone,
    );
    assert.equal(
      writeError(new ApiError('DUPLICATE_CUSTOMER_CODE', 409), copy, 'customer'),
      copy.duplicateCustomerCode,
    );
    assert.equal(
      writeError(new ApiError('CUSTOMER_VERSION_CONFLICT', 409), copy, 'customer'),
      copy.customerVersionConflict,
    );
  }
});

test('uncertain financial writes and session failures use actionable localized copy', () => {
  const copy = dictionaries.hi;
  assert.equal(writeError(new ApiError('NETWORK_UNCERTAIN', 0), copy, 'entry'), copy.uncertain);
  assert.equal(
    writeError(new ApiError('NETWORK_UNCERTAIN', 0), copy, 'customer'),
    copy.customerUncertain,
  );
  assert.equal(writeError(new ApiError('UNAUTHORIZED', 401), copy, 'entry'), copy.sessionExpired);
  assert.equal(
    writeError(new ApiError('INSUFFICIENT_BALANCE', 409), copy, 'entry'),
    copy.overpayment,
  );
});
