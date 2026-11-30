import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthApiError } from '@supabase/supabase-js';
import { dictionaries } from '../src/lib/i18n';
import { authErrorMessage } from '../src/features/auth/errors';

test('sign-in errors give actionable recovery without displaying provider text', () => {
  for (const copy of Object.values(dictionaries)) {
    for (const [code, expected] of [
      ['phone_provider_disabled', copy.authSmsUnavailable],
      ['sms_send_failed', copy.authSmsFailed],
      ['over_sms_send_rate_limit', copy.authRateLimited],
      ['over_email_send_rate_limit', copy.authRateLimited],
      ['over_request_rate_limit', copy.authRateLimited],
      ['otp_expired', copy.authCodeExpired],
      ['captcha_failed', copy.authCaptchaFailed],
    ] as const) {
      assert.equal(
        authErrorMessage(new AuthApiError('private provider detail', 400, code), copy),
        expected,
      );
    }
    assert.equal(
      authErrorMessage(new TypeError('private network detail'), copy),
      copy.authConnectionError,
    );
    assert.equal(authErrorMessage(new Error('private unknown detail'), copy), copy.authError);
  }
});
