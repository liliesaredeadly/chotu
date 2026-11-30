import { ApiError } from './api';
import type { Copy } from './i18n';
import { normalizeIndianMobile } from '@chotu/contracts';

/** Keep transport internals out of product copy; never claim an uncertain write failed. */
export function writeError(error: unknown, copy: Copy, resource: 'customer' | 'entry'): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return copy.sessionExpired;
    if (error.code === 'DUPLICATE_PHONE') return copy.duplicatePhone;
    if (error.code === 'DUPLICATE_CUSTOMER_CODE') return copy.duplicateCustomerCode;
    if (error.code === 'CUSTOMER_VERSION_CONFLICT') return copy.customerVersionConflict;
    if (error.code === 'NETWORK_UNCERTAIN') {
      return resource === 'entry' ? copy.uncertain : copy.customerUncertain;
    }
    if (error.code === 'INSUFFICIENT_BALANCE' || error.code === 'PAYMENT_EXCEEDS_BALANCE') {
      return copy.overpayment;
    }
  }
  return copy.error;
}

export function isIndianMobile(value: string): boolean {
  return normalizeIndianMobile(value) !== null;
}
