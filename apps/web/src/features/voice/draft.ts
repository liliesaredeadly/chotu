import { parseInrToPaise } from '@chotu/contracts';
import type { CreateEntry, Customer } from '@chotu/contracts';

export function todayInIndia(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}
export function validTransactionDate(value: string, today = todayInIndia()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '2000-01-01' || value > today) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export interface VoiceDraftInput {
  customer: Customer | null;
  kind: string;
  amount: string;
  note: string;
  transactionDate: string;
  multipleTransactions: boolean;
  needsReview: boolean;
  reviewed: boolean;
}
export function validateVoiceDraft(input: VoiceDraftInput, today = todayInIndia()) {
  const amountPaise = parseInrToPaise(input.amount);
  const errors = {
    customer: !input.customer,
    kind: input.kind !== 'udhaar' && input.kind !== 'payment',
    amount: amountPaise === null,
    note: input.note.trim().length > 500,
    transactionDate: !validTransactionDate(input.transactionDate, today),
    multiple: input.multipleTransactions,
    review: input.needsReview && !input.reviewed,
  };
  const draft: CreateEntry | null = Object.values(errors).some(Boolean)
    ? null
    : {
        customerId: input.customer!.id,
        kind: input.kind as 'udhaar' | 'payment',
        amountPaise: amountPaise!,
        transactionDate: input.transactionDate,
        ...(input.note.trim() ? { note: input.note.trim() } : {}),
      };
  return { errors, draft };
}
