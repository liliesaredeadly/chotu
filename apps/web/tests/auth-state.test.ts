import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Session } from '@supabase/supabase-js';
import { reduceAuthState } from '../src/features/auth/use-auth';

const session: Session = {
  access_token: 'test-token',
  refresh_token: 'test-refresh',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    aud: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-01-01T00:00:00.000Z',
  },
};

test('an authentication initialization failure clears any previously observed session', () => {
  const failed = reduceAuthState({ session, loading: true, failed: false }, { type: 'failed' });
  assert.equal(failed.session, null);
  assert.equal(failed.loading, false);
  assert.equal(failed.failed, true);
});

test('a fresh authenticated session recovers the failure state without a page reload', () => {
  const recovered = reduceAuthState(
    { session: null, loading: false, failed: true },
    { type: 'session', session },
  );
  assert.equal(recovered.session, session);
  assert.equal(recovered.loading, false);
  assert.equal(recovered.failed, false);
});

test('retrying failed authentication starts a fresh check without restoring stale private data', () => {
  const retrying = reduceAuthState({ session, loading: false, failed: true }, { type: 'retry' });
  assert.equal(retrying.session, null);
  assert.equal(retrying.loading, true);
  assert.equal(retrying.failed, false);
});
