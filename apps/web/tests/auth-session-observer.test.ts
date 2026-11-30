import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthApiError } from '@supabase/supabase-js';
import { observeAuthSession } from '../src/features/auth/session-observer';
import { reduceAuthState } from '../src/features/auth/use-auth';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function session(id: string, accessToken = `token-${id}`): Session {
  return {
    access_token: accessToken,
    refresh_token: `refresh-${id}`,
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id,
      aud: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00.000Z',
    },
  };
}

const shopA = session('11111111-1111-4111-8111-111111111111');
const shopB = session('22222222-2222-4222-8222-222222222222');
const settled = () => new Promise<void>((resolve) => setImmediate(resolve));

function fixture(synchronousSession?: Session) {
  const initial = deferred<{ data: { session: Session | null }; error: unknown }>();
  const reading = deferred<void>();
  let listener!: (event: AuthChangeEvent, session: Session | null) => void;
  let unsubscribed = 0;
  let state: Parameters<typeof reduceAuthState>[0] = {
    session: null,
    loading: true,
    failed: false,
  };
  const updates: unknown[] = [];
  const auth = {
    onAuthStateChange(callback: typeof listener) {
      listener = callback;
      if (synchronousSession) callback('SIGNED_IN', synchronousSession);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              unsubscribed++;
            },
          },
        },
      };
    },
    getSession() {
      reading.resolve();
      return initial.promise;
    },
  };
  const stop = observeAuthSession(
    async () => auth,
    (update) => {
      updates.push(update);
      state = reduceAuthState(state, update);
    },
  );
  return {
    auth,
    initial,
    reading: reading.promise,
    stop,
    emit: (event: AuthChangeEvent, next: Session | null) => listener(event, next),
    state: () => state,
    updates,
    unsubscribed: () => unsubscribed,
  };
}

test('a delayed initial session cannot restore an account after SIGNED_OUT', async () => {
  const observed = fixture();
  await observed.reading;
  observed.emit('SIGNED_OUT', null);
  observed.initial.resolve({ data: { session: shopA }, error: null });
  await settled();
  assert.equal(observed.state().session, null);
  assert.equal(observed.state().failed, false);
  assert.equal(observed.updates.length, 1);
  observed.stop();
});

test('a delayed initial session cannot replace a newer signed-in account', async () => {
  const observed = fixture();
  await observed.reading;
  observed.emit('SIGNED_IN', shopB);
  observed.initial.resolve({ data: { session: shopA }, error: null });
  await settled();
  assert.equal(observed.state().session, shopB);
  assert.equal(observed.state().failed, false);
  assert.equal(observed.updates.length, 1);
  observed.stop();
});

test('initial read rejection or returned failure cannot overwrite a newer auth event', async () => {
  for (const next of [null, shopB]) {
    for (const reject of [false, true]) {
      const observed = fixture();
      await observed.reading;
      observed.emit(next ? 'SIGNED_IN' : 'SIGNED_OUT', next);
      if (reject) observed.initial.reject(new Error('stale initial read'));
      else
        observed.initial.resolve({
          data: { session: null },
          error: new AuthApiError('stale initial read', 401, undefined),
        });
      await settled();
      assert.equal(observed.state().session, next);
      assert.equal(observed.state().failed, false);
      assert.equal(observed.updates.length, 1);
      observed.stop();
    }
  }
});

test('a synchronous subscription event is authoritative over the initial read', async () => {
  const observed = fixture(shopB);
  await observed.reading;
  observed.initial.resolve({ data: { session: shopA }, error: null });
  await settled();
  assert.equal(observed.state().session, shopB);
  observed.stop();
});

test('a same-account token refresh keeps the newest session while initialization is pending', async () => {
  const observed = fixture();
  await observed.reading;
  const refreshed = { ...shopA, access_token: 'new-token' };
  observed.emit('SIGNED_IN', shopA);
  observed.emit('TOKEN_REFRESHED', refreshed);
  observed.initial.resolve({ data: { session: shopA }, error: null });
  await settled();
  assert.equal(observed.state().session, refreshed);
  assert.equal(observed.state().session?.user.id, shopA.user.id);
  assert.equal(observed.state().failed, false);
  observed.stop();
});

test('a delayed INITIAL_SESSION cannot overwrite a newer live auth event', async () => {
  const refreshed = { ...shopA, access_token: 'refreshed-token' };
  for (const [event, next] of [
    ['SIGNED_OUT', null],
    ['SIGNED_IN', shopB],
    ['TOKEN_REFRESHED', refreshed],
  ] as const) {
    const observed = fixture();
    await observed.reading;
    observed.emit(event, next);
    observed.emit('INITIAL_SESSION', shopA);
    observed.initial.resolve({ data: { session: shopA }, error: null });
    await settled();
    assert.equal(observed.state().session, next);
    assert.equal(observed.state().failed, false);
    assert.equal(observed.updates.length, 1);
    observed.stop();
  }
});

test('INITIAL_SESSION establishes the initial state before any live auth event', async () => {
  const observed = fixture();
  await observed.reading;
  observed.emit('INITIAL_SESSION', shopA);
  observed.initial.reject(new Error('superseded initial read'));
  await settled();
  assert.equal(observed.state().session, shopA);
  assert.equal(observed.state().loading, false);
  assert.equal(observed.state().failed, false);
  observed.emit('SIGNED_IN', shopB);
  assert.equal(observed.state().session, shopB);
  observed.stop();
});

test('cleanup retires the old initial read and queued events before a retry starts', async () => {
  for (const reject of [false, true]) {
    const previous = fixture();
    await previous.reading;
    previous.stop();
    const retry = fixture();
    await retry.reading;
    retry.emit('SIGNED_IN', shopB);
    previous.emit('SIGNED_IN', shopA);
    if (reject) previous.initial.reject(new Error('old initialization failed'));
    else previous.initial.resolve({ data: { session: shopA }, error: null });
    retry.initial.resolve({ data: { session: shopB }, error: null });
    await settled();
    assert.equal(previous.unsubscribed(), 1);
    assert.equal(previous.updates.length, 0);
    assert.equal(retry.state().session, shopB);
    assert.equal(retry.state().failed, false);
    retry.stop();
  }
});

test('cleanup before client loading completes prevents subscription and initialization', async () => {
  const loaded = deferred<ReturnType<typeof fixture>['auth']>();
  let subscribed = 0;
  let reads = 0;
  let updates = 0;
  const stop = observeAuthSession(
    () => loaded.promise,
    () => updates++,
  );
  stop();
  loaded.resolve({
    onAuthStateChange() {
      ++subscribed;
      return { data: { subscription: { unsubscribe() {} } } };
    },
    async getSession() {
      ++reads;
      return { data: { session: shopA }, error: null };
    },
  });
  await settled();
  assert.equal(updates, 0);
  assert.equal(subscribed, 0);
  assert.equal(reads, 0);
});

test('without a newer event the initial read still establishes a session or reports failure', async () => {
  const successful = fixture();
  await successful.reading;
  successful.initial.resolve({ data: { session: shopA }, error: null });
  await settled();
  assert.equal(successful.state().session, shopA);
  assert.equal(successful.state().loading, false);
  successful.emit('SIGNED_OUT', null);
  assert.equal(successful.state().session, null);
  successful.stop();

  const failed = fixture();
  await failed.reading;
  failed.initial.reject(new Error('initial read failed'));
  await settled();
  assert.equal(failed.state().session, null);
  assert.equal(failed.state().failed, true);
  assert.equal(failed.state().loading, false);
  failed.stop();
});
