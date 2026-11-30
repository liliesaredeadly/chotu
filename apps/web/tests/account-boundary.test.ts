import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { AccountBoundary } from '../src/components/ui';

test('private workspace state gets a fresh identity after sign-out or an account change', () => {
  const privateDraft = createElement('input', { defaultValue: 'private customer search' });
  const key = (ownerId?: string) => AccountBoundary({ ownerId, children: privateDraft }).key;

  assert.notEqual(key('shop-a'), key(), 'sign-out must unmount private state');
  assert.notEqual(key('shop-a'), key('shop-b'), 'another account must start with fresh state');
  assert.equal(key('shop-a'), key('shop-a'), 'same-account token refresh must preserve drafts');
});
