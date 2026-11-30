import { CUSTOMER_CODE_PATTERN, normalizeIndianMobile } from '@chotu/contracts';
import { z } from 'zod';
import type { LedgerRepository } from '../ledger/repository.js';

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
};
const code = z.string().trim().toUpperCase().regex(CUSTOMER_CODE_PATTERN);
const phone = z
  .string()
  .trim()
  .max(32)
  .transform((value, context) => {
    const normalized = normalizeIndianMobile(value);
    if (normalized === null) {
      context.addIssue({ code: 'custom', message: 'Enter a valid Indian mobile number.' });
      return z.NEVER;
    }
    return normalized;
  });
const customerFields = { name: z.string().trim().min(1).max(100), phone };
const createInput = z.strictObject({
  ...customerFields,
  customerCode: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    code.optional(),
  ),
});
const updateInput = z.strictObject({
  ...customerFields,
  customerCode: code,
  version: z.number().int().min(1).max(2_147_483_646),
});
const params = z.strictObject({ id: z.uuid() });
const query = z.strictObject({
  ...pagination,
  search: z.string().trim().max(100).optional(),
  balance: z.enum(['all', 'outstanding', 'settled']).default('all'),
});
const historyQuery = z.strictObject({
  ...pagination,
  kind: z.enum(['udhaar', 'payment', 'adjustment']).optional(),
});

export class CustomerService {
  constructor(private readonly repository: LedgerRepository) {}
  list(ownerId: string, input: unknown) {
    return this.repository.listCustomers(ownerId, query.parse(input));
  }
  create(ownerId: string, input: unknown) {
    return this.repository.createCustomer(ownerId, createInput.parse(input));
  }
  get(ownerId: string, input: unknown) {
    return this.repository.getCustomer(ownerId, params.parse(input).id);
  }
  update(ownerId: string, parameters: unknown, input: unknown) {
    return this.repository.updateCustomer(
      ownerId,
      params.parse(parameters).id,
      updateInput.parse(input),
    );
  }
  async history(ownerId: string, parameters: unknown, input: unknown) {
    const { id } = params.parse(parameters);
    const filter = historyQuery.parse(input);
    await this.repository.getCustomer(ownerId, id);
    return this.repository.listEntries(ownerId, { ...filter, customerId: id });
  }
}
