import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmailLinkCompletion, emailLinkRedirectUrl } from '../src/features/auth/email-link';

test('email sign-in always returns to CHOTU’s callback on the requesting origin', () => {
  assert.equal(
    emailLinkRedirectUrl('http://127.0.0.1:3000'),
    'http://127.0.0.1:3000/auth/callback',
  );
  assert.equal(
    emailLinkRedirectUrl('http://localhost:3000'),
    'http://localhost:3000/auth/callback',
  );
  assert.equal(
    emailLinkRedirectUrl('https://chotu.example'),
    'https://chotu.example/auth/callback',
  );
});

test('repeated callback effects share one exchange and scrub the URL before it starts', async () => {
  const events: string[] = [];
  let finish!: () => void;
  const complete = createEmailLinkCompletion({
    href: 'http://localhost:3000/auth/callback?code=one-use-code&next=https://other.example#private',
    clearUrl: () => events.push('cleared'),
    exchangeCode: (code) => {
      events.push(`exchange:${code}`);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
  });

  const first = complete();
  const repeatedEffect = complete();
  assert.equal(repeatedEffect, first);
  assert.deepEqual(events, ['cleared', 'exchange:one-use-code']);
  finish();
  await first;
  await complete();
  assert.deepEqual(events, ['cleared', 'exchange:one-use-code']);
});

test('missing, empty, ambiguous and provider-error callbacks never exchange a code', async () => {
  for (const suffix of [
    '',
    '?code=',
    '?code=%20',
    '?code=first&code=second',
    '?error=access_denied&error_description=private',
    '?code=unused&error_code=otp_expired',
    '#access_token=implicit-token',
    '?code=unused#error=access_denied',
  ]) {
    let cleared = 0;
    let exchanges = 0;
    const complete = createEmailLinkCompletion({
      href: `http://localhost:3000/auth/callback${suffix}`,
      clearUrl: () => {
        cleared++;
      },
      exchangeCode: async () => {
        exchanges++;
      },
    });

    await assert.rejects(complete());
    assert.equal(cleared, 1, suffix);
    assert.equal(exchanges, 0, suffix);
  }
});

test('an expired or failed exchange is not retried by a repeated callback effect', async () => {
  let exchanges = 0;
  const complete = createEmailLinkCompletion({
    href: 'http://localhost:3000/auth/callback?code=expired',
    clearUrl: () => {},
    exchangeCode: async () => {
      exchanges++;
      throw new Error('Rejected by the auth provider');
    },
  });

  await assert.rejects(complete());
  await assert.rejects(complete());
  assert.equal(exchanges, 1);
});

test('callback exchange does not start if removing sensitive URL parameters fails', async () => {
  let exchanges = 0;
  const complete = createEmailLinkCompletion({
    href: 'http://localhost:3000/auth/callback?code=one-use-code',
    clearUrl: () => {
      throw new Error('History unavailable');
    },
    exchangeCode: async () => {
      exchanges++;
    },
  });

  await assert.rejects(complete());
  assert.equal(exchanges, 0);
});
