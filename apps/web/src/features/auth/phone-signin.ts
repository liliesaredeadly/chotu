import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizeIndianMobile } from '@chotu/contracts';

export async function requestPhoneCode(
  auth: Pick<SupabaseClient['auth'], 'signInWithOtp'>,
  phone: string,
): Promise<string> {
  const normalized = normalizeIndianMobile(phone);
  if (!normalized) throw new Error('Invalid mobile number');
  const { error } = await auth.signInWithOtp({
    phone: normalized,
    options: { channel: 'sms' },
  });
  if (error) throw error;
  return normalized;
}

export async function verifyPhoneCode(
  auth: Pick<SupabaseClient['auth'], 'verifyOtp'>,
  phone: string,
  code: string,
): Promise<void> {
  const normalized = normalizeIndianMobile(phone);
  const token = code.trim();
  if (!normalized) throw new Error('Invalid mobile number');
  if (!/^\d{6,10}$/.test(token)) throw new Error('Invalid verification code');
  const { data, error } = await auth.verifyOtp({ phone: normalized, token, type: 'sms' });
  if (error) throw error;
  if (!data.session) throw new Error('Session missing');
}
