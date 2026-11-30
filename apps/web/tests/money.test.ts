import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRupees, currency, dateTime } from '../src/lib/money';

test('decimal rupees convert to integer paise without binary rounding', () => {
  assert.equal(parseRupees('0.29'), 29);
  assert.equal(parseRupees(' 123.4 '), 12340);
  assert.equal(parseRupees('1000000'), 100000000);
});
test('invalid, zero, negative, excessive and sub-paise amounts are rejected', () => {
  for (const value of ['', '0', '-1', '0.001', '1e3', '1,000', '1000001', 'Infinity']) {
    assert.equal(parseRupees(value), null, value);
  }
});
test('Indian currency grouping keeps paise visible', () => {
  assert.equal(currency(12345678, 'en'), '₹1,23,456.78');
  assert.equal(currency(2900, 'hi'), '₹29');
});

test('historical transaction dates include the year and use Indian time', () => {
  const rendered = dateTime('2023-12-31T23:30:00Z', 'en');
  assert.match(rendered, /2024/);
  assert.match(rendered, /1 Jan/);
});
