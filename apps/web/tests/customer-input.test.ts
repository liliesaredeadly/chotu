import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateCustomerDraft } from '../src/features/customers/customer-input';

test('customer details normalize phone and shop code consistently before a duplicate-sensitive save', () => {
  for (const phone of ['9876543210', '+91 98765-43210', '91 (98765) 43210']) {
    const result = validateCustomerDraft(
      { name: '  रवि कुमार  ', phone, customerCode: '  shop-42 ' },
      false,
    );
    assert.equal(result.valid, true);
    assert.equal(result.name, 'रवि कुमार');
    assert.equal(result.phone, '+919876543210');
    assert.equal(result.customerCode, 'SHOP-42');
  }
});

test('a new customer can receive an automatic code but editing requires the existing code', () => {
  const draft = { name: 'Ravi', phone: '9876543210', customerCode: '' };
  assert.equal(validateCustomerDraft(draft, false).valid, true);
  assert.equal(validateCustomerDraft(draft, true).errors.customerCode, true);
});

test('customer validation rejects missing or invalid phone, name and shop code', () => {
  const result = validateCustomerDraft({ name: ' ', phone: '', customerCode: 'BAD/CODE' }, true);
  assert.deepEqual(result.errors, { name: true, phone: true, customerCode: true });
  assert.equal(result.valid, false);
  for (const phone of ['1234567890', '+1 9876543210', '987654321', '98765432100']) {
    assert.equal(
      validateCustomerDraft({ name: 'Ravi', phone, customerCode: 'SHOP-42' }, false).errors.phone,
      true,
    );
  }
});
