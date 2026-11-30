import type { Copy } from '@/lib/i18n';

export function authErrorMessage(error: unknown, copy: Copy): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  switch (code) {
    case 'phone_provider_disabled':
      return copy.authSmsUnavailable;
    case 'sms_send_failed':
      return copy.authSmsFailed;
    case 'over_sms_send_rate_limit':
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return copy.authRateLimited;
    case 'otp_expired':
      return copy.authCodeExpired;
    case 'captcha_failed':
      return copy.authCaptchaFailed;
  }
  if (
    error instanceof TypeError ||
    (error instanceof Error && error.name === 'AuthRetryableFetchError')
  ) {
    return copy.authConnectionError;
  }
  return copy.authError;
}
