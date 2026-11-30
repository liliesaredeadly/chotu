import { parseInrToPaise } from '@chotu/contracts';
import type {
  AssistantUnderstanding,
  TransactionExtraction,
  UnderstandingIssue,
} from '@chotu/contracts';
import { z } from 'zod';
import type { LedgerRepository } from '../ledger/repository.js';
import { ApiError } from '../../errors.js';
import type { AssistantProvider } from './provider.js';
import { isValidTransactionDate, todayIstDate } from '../ledger/dates.js';

export const voiceLanguage = z.enum(['hi', 'bn', 'en', 'hinglish']);
const requestSchema = z.strictObject({
  transcript: z.string().trim().min(1).max(2000),
  language: voiceLanguage,
});
const extractionSchema = z.strictObject({
  customerName: z.string().trim().max(100).nullable(),
  kind: z.enum(['udhaar', 'payment']).nullable(),
  amountRupees: z.string().trim().max(32).nullable(),
  description: z.string().trim().max(500).nullable(),
  transactionDate: z.string().max(10).nullable(),
  language: z.enum(['hi', 'bn', 'en', 'hinglish', 'unknown']),
  confidence: z.number().min(0).max(1),
  multipleTransactions: z.boolean(),
});
export const todayInIndia = todayIstDate;
const normalizedName = (name: string) =>
  name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');

/** This service is deliberately given no financial write capability. */
export class AssistantService {
  constructor(
    private readonly customers: Pick<LedgerRepository, 'listCustomers' | 'getCustomer'>,
    private readonly provider: AssistantProvider,
    private readonly today: () => string = todayInIndia,
  ) {}

  async understand(ownerId: string, input: unknown): Promise<AssistantUnderstanding> {
    const { transcript, language } = requestSchema.parse(input);
    const today = this.today();
    const output = extractionSchema.safeParse(
      await this.provider.extract(transcript, language, today),
    );
    if (!output.success)
      throw new ApiError(
        503,
        'AI_RESPONSE_INVALID',
        'The assistant returned an invalid draft. Please clarify the text or enter the transaction manually.',
      );
    const extraction: TransactionExtraction = output.data;
    const issues: UnderstandingIssue[] = [];
    let customer: AssistantUnderstanding['customer'] = null;
    let candidates: AssistantUnderstanding['candidates'] = [];
    if (!extraction.customerName) issues.push('customer_missing');
    else {
      const matches = await this.customers.listCustomers(ownerId, {
        search: extraction.customerName,
        limit: 21,
        offset: 0,
      });
      candidates = matches.items;
      const exact = candidates.filter(
        (candidate) => normalizedName(candidate.name) === normalizedName(extraction.customerName!),
      );
      if (!matches.total) issues.push('customer_not_found');
      else if (matches.total > candidates.length || exact.length !== 1)
        issues.push('customer_ambiguous');
      else customer = exact[0]!;
    }
    const amountPaise =
      extraction.amountRupees === null ? null : parseInrToPaise(extraction.amountRupees);
    if (extraction.amountRupees === null) issues.push('amount_missing');
    else if (amountPaise === null) issues.push('amount_invalid');
    if (!extraction.kind) issues.push('type_unclear');
    const transactionDate = extraction.transactionDate ?? today;
    if (!isValidTransactionDate(transactionDate, today)) issues.push('date_invalid');
    if (extraction.confidence < 0.8 || extraction.language === 'unknown')
      issues.push('low_confidence');
    if (extraction.multipleTransactions) issues.push('multiple_transactions');
    const draft =
      !issues.length && customer && amountPaise !== null && extraction.kind
        ? {
            customerId: customer.id,
            kind: extraction.kind,
            amountPaise,
            transactionDate,
            ...(extraction.description ? { note: extraction.description } : {}),
          }
        : null;
    return {
      status: draft ? 'ready' : 'clarification_required',
      transcript,
      extraction,
      candidates,
      customer,
      draft,
      issues,
    };
  }
}
