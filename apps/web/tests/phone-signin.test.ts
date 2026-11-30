import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { requestPhoneCode, verifyPhoneCode } from '../src/features/auth/phone-signin';

function authProvider(body: object = {}, status = 200) {
  const requests: { url: string; method?: string; body: Record<string, unknown> }[] = [];
  const client = createClient('https://project.supabase.co', 'test-publishable-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init) => {
        requests.push({
          url: String(input),
          method: init?.method,
          body: JSON.parse(String(init?.body)),
        });
        return new Response(JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
        });
      },
    },
  });
  return { auth: client.auth, requests };
}

const verifiedPhoneSession = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: '11111111-1111-4111-8111-111111111111',
    aud: 'authenticated',
    role: 'authenticated',
    phone: '+919876543210',
    app_metadata: { provider: 'phone', providers: ['phone'] },
    user_metadata: {},
    identities: [],
    created_at: '2026-01-01T00:00:00.000Z',
  },
};

test('requesting a phone code normalizes Indian mobile formats and sends only an SMS request', async () => {
  for (const phone of ['98765 43210', '919876543210', '+91 (98765) 43210']) {
    const { auth, requests } = authProvider();
    assert.equal(await requestPhoneCode(auth, phone), '+919876543210');
    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.url, 'https://project.supabase.co/auth/v1/otp');
    assert.equal(requests[0]?.method, 'POST');
    assert.deepEqual(requests[0]?.body, {
      phone: '+919876543210',
      data: {},
      create_user: true,
      gotrue_meta_security: {},
      channel: 'sms',
    });
  }
});

test('invalid mobile numbers never request an SMS', async () => {
  const { auth, requests } = authProvider();
  for (const phone of ['', '1234567890', '987654321', '+12025550123', '9876543210x']) {
    await assert.rejects(requestPhoneCode(auth, phone));
  }
  assert.equal(requests.length, 0);
});

test('requesting a phone code preserves the provider failure instead of reporting success', async () => {
  const { auth } = authProvider(
    { code: 'sms_send_failed', msg: 'SMS provider is unavailable' },
    422,
  );
  await assert.rejects(
    requestPhoneCode(auth, '9876543210'),
    (failure: unknown) =>
      typeof failure === 'object' &&
      failure !== null &&
      'code' in failure &&
      failure.code === 'sms_send_failed',
  );
});

test('phone verification trims the code and establishes a phone-only session through SMS', async () => {
  for (const code of [' 123456 ', '1234567890']) {
    const { auth, requests } = authProvider(verifiedPhoneSession);
    await verifyPhoneCode(auth, '91 98765 43210', code);
    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.url, 'https://project.supabase.co/auth/v1/verify');
    assert.equal(requests[0]?.method, 'POST');
    assert.deepEqual(requests[0]?.body, {
      phone: '+919876543210',
      token: code.trim(),
      type: 'sms',
      gotrue_meta_security: {},
    });
    const { data } = await auth.getSession();
    assert.equal(data.session?.user.id, '11111111-1111-4111-8111-111111111111');
    assert.equal(data.session?.user.phone, '+919876543210');
  }
});

test('invalid mobile numbers never submit a verification code', async () => {
  const { auth, requests } = authProvider(verifiedPhoneSession);
  for (const phone of ['', '1234567890', '+12025550123']) {
    await assert.rejects(verifyPhoneCode(auth, phone, '123456'));
  }
  assert.equal(requests.length, 0);
});

test('codes outside six to ten digits never reach the provider', async () => {
  const { auth, requests } = authProvider(verifiedPhoneSession);
  for (const code of ['', '12345', '12345678901', '12345x', '123 456', '１２３４５６']) {
    await assert.rejects(verifyPhoneCode(auth, '9876543210', code));
  }
  assert.equal(requests.length, 0);
});

test('phone verification preserves expired-code provider errors', async () => {
  const { auth } = authProvider({ code: 'otp_expired', msg: 'Token has expired' }, 403);
  await assert.rejects(
    verifyPhoneCode(auth, '9876543210', '123456'),
    (failure: unknown) =>
      typeof failure === 'object' &&
      failure !== null &&
      'code' in failure &&
      failure.code === 'otp_expired',
  );
});

test('a successful verification response without a session cannot sign the shopkeeper in', async () => {
  const { auth } = authProvider({ user: verifiedPhoneSession.user });
  await assert.rejects(verifyPhoneCode(auth, '9876543210', '123456'));
  const { data } = await auth.getSession();
  assert.equal(data.session, null);
});
