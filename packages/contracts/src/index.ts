/** JSON boundary shared by the browser and API; amounts are integer paise. */
export const MAX_AMOUNT_PAISE = 100_000_000;
export type EntryKind = 'udhaar' | 'payment' | 'adjustment';
export type AdjustmentDirection = 'increase' | 'decrease';
export type VoiceLanguage = 'hi' | 'bn' | 'en' | 'hinglish';
export type CustomerBalanceFilter = 'all' | 'outstanding' | 'settled';

export interface Customer {
  id: string;
  customerCode: string;
  name: string;
  phone: string | null;
  balancePaise: number;
  lastTransactionAt: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface LedgerEntry {
  id: string;
  customerId: string;
  customerName: string;
  kind: EntryKind;
  amountPaise: number;
  note: string | null;
  createdAt: string;
  transactionDate: string;
  adjustmentDirection: AdjustmentDirection | null;
  correctsEntryId: string | null;
  previousBalancePaise: number | null;
  currentBalancePaise: number | null;
  balanceChangePaise: number;
}

export type EntryReconciliation = { status: 'saved'; entry: LedgerEntry } | { status: 'not_saved' };

export interface Overview {
  summary: {
    outstandingPaise: number;
    todayUdhaarPaise: number;
    receivedThisMonthPaise: number;
    customerCount: number;
  };
  recentEntries: LedgerEntry[];
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateCustomer {
  name: string;
  phone: string;
  customerCode?: string;
}

export interface UpdateCustomer {
  name: string;
  phone: string;
  customerCode: string;
  version: number;
}

/** Contact identity only, never an authentication credential. */
export function normalizeIndianMobile(value: string): string | null {
  const compact = value.trim().replace(/[\s()-]/g, '');
  const national = compact.startsWith('+91')
    ? compact.slice(3)
    : compact.length === 12 && compact.startsWith('91')
      ? compact.slice(2)
      : compact;
  return /^[6-9]\d{9}$/.test(national) ? `+91${national}` : null;
}

export const CUSTOMER_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{0,31}$/;

export interface CreateEntry {
  customerId: string;
  kind: EntryKind;
  amountPaise: number;
  note?: string;
  transactionDate?: string;
  adjustmentDirection?: AdjustmentDirection;
  correctsEntryId?: string;
}

/** Exact decimal parsing; neither models nor floating-point multiplication calculate money. */
export function parseInrToPaise(value: string): number | null {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole = '0', fraction = ''] = value.trim().split('.');
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return paise > 0 && paise <= MAX_AMOUNT_PAISE ? paise : null;
}

export interface TransactionExtraction {
  customerName: string | null;
  kind: 'udhaar' | 'payment' | null;
  amountRupees: string | null;
  description: string | null;
  transactionDate: string | null;
  language: VoiceLanguage | 'unknown';
  confidence: number;
  multipleTransactions: boolean;
}
export type UnderstandingIssue =
  | 'customer_missing'
  | 'customer_not_found'
  | 'customer_ambiguous'
  | 'amount_missing'
  | 'amount_invalid'
  | 'type_unclear'
  | 'date_invalid'
  | 'low_confidence'
  | 'multiple_transactions';
export interface AssistantUnderstanding {
  status: 'ready' | 'clarification_required';
  transcript: string;
  extraction: TransactionExtraction;
  candidates: Customer[];
  customer: Customer | null;
  draft: CreateEntry | null;
  issues: UnderstandingIssue[];
}
export interface AssistantStatus {
  understanding: boolean;
  transcription: boolean;
}
export interface TranscriptionResult {
  text: string;
  language: VoiceLanguage;
}

export interface ApiErrorBody {
  error: { code: string; message: string; requestId: string };
}

export interface Readiness {
  status: 'ready' | 'not_ready';
  checks: {
    database: 'ok' | 'not_configured' | 'unavailable';
    auth: 'configured' | 'not_configured';
  };
}
