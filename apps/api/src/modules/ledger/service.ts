import { MAX_AMOUNT_PAISE } from '@chotu/contracts';
import { z } from 'zod';
import type { LedgerRepository } from './repository.js';
import { isValidTransactionDate } from './dates.js';

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
};
const entriesQuery = z.strictObject({
  ...pagination,
  customerId: z.uuid().optional(),
  kind: z.enum(['udhaar', 'payment', 'adjustment']).optional(),
});
const entryInput = z
  .strictObject({
    customerId: z.uuid(),
    kind: z.enum(['udhaar', 'payment', 'adjustment']),
    amountPaise: z.number().int().min(1).max(MAX_AMOUNT_PAISE),
    note: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((value) => value || undefined),
    transactionDate: z
      .string()
      .refine(
        (value) => isValidTransactionDate(value),
        'Choose a valid transaction date from2000 through today in IST.',
      )
      .optional(),
    adjustmentDirection: z.enum(['increase', 'decrease']).optional(),
    correctsEntryId: z.uuid().optional(),
  })
  .superRefine((input, context) => {
    if (input.kind === 'adjustment') {
      if (!input.adjustmentDirection)
        context.addIssue({
          code: 'custom',
          path: ['adjustmentDirection'],
          message: 'Choose the adjustment direction.',
        });
      if (!input.correctsEntryId)
        context.addIssue({
          code: 'custom',
          path: ['correctsEntryId'],
          message: 'Reference the original entry.',
        });
      if (!input.note)
        context.addIssue({
          code: 'custom',
          path: ['note'],
          message: 'An adjustment reason is required.',
        });
    } else if (input.adjustmentDirection || input.correctsEntryId) {
      context.addIssue({
        code: 'custom',
        message: 'Only adjustments may contain correction metadata.',
      });
    }
  });

/** Transport validation stays separate from SQL; identity is always supplied by auth. */
export class LedgerService {
  constructor(private readonly repository: LedgerRepository) {}
  overview(ownerId: string) {
    return this.repository.overview(ownerId);
  }
  entries(ownerId: string, query: unknown) {
    return this.repository.listEntries(ownerId, entriesQuery.parse(query));
  }
  getEntry(ownerId: string, params: unknown) {
    return this.repository.getEntry(ownerId, z.strictObject({ id: z.uuid() }).parse(params).id);
  }
  createEntry(ownerId: string, body: unknown, key: unknown) {
    return this.repository.createEntry(ownerId, entryInput.parse(body), z.uuid().parse(key));
  }
  reconcileEntry(ownerId: string, body: unknown) {
    const input = z.strictObject({ customerId: z.uuid(), idempotencyKey: z.uuid() }).parse(body);
    return this.repository.reconcileEntry(ownerId, input.customerId, input.idempotencyKey);
  }
}
