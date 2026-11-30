import { randomUUID } from 'node:crypto';
import type {
  CreateCustomer,
  CreateEntry,
  Customer,
  LedgerEntry,
  Overview,
  Page,
  UpdateCustomer,
  EntryKind,
  AdjustmentDirection,
  EntryReconciliation,
} from '@chotu/contracts';
import { PostgresCustomerRepository } from '../customers/repository.js';
import type { CustomerRepository, CustomerQuery } from '../customers/repository.js';
import type { Database, SqlExecutor } from '../../db/database.js';
import { ApiError } from '../../errors.js';
import { todayIstDate } from './dates.js';
import { entryDeltaSql } from './balance-sql.js';

export interface Pagination {
  limit: number;
  offset: number;
}
export interface EntryQuery extends Pagination {
  customerId?: string;
  kind?: EntryKind;
}
export interface LedgerRepository extends CustomerRepository {
  ready(): Promise<boolean>;
  overview(ownerId: string): Promise<Overview>;
  listCustomers(ownerId: string, query: CustomerQuery): Promise<Page<Customer>>;
  createCustomer(ownerId: string, input: CreateCustomer): Promise<Customer>;
  listEntries(ownerId: string, query: EntryQuery): Promise<Page<LedgerEntry>>;
  getEntry(ownerId: string, id: string): Promise<LedgerEntry>;
  reconcileEntry(ownerId: string, customerId: string, key: string): Promise<EntryReconciliation>;
  createEntry(
    ownerId: string,
    input: CreateEntry,
    key: string,
  ): Promise<{ entry: LedgerEntry; replayed: boolean }>;
}

interface EntryRow {
  id: string;
  customer_id: string;
  customer_name: string;
  kind: EntryKind;
  amount_paise: number;
  note: string | null;
  created_at: Date | string;
  transaction_date: string;
  transaction_date_explicit: boolean;
  adjustment_direction: AdjustmentDirection | null;
  corrects_entry_id: string | null;
  previous_balance_paise: string | number | null;
  current_balance_paise: string | number | null;
}
const entryColumns = `e.id, e.customer_id, COALESCE(e.customer_name_snapshot, c.name) AS customer_name, e.kind, e.amount_paise, e.note, e.created_at,
  to_char(COALESCE(e.transaction_date, (e.created_at AT TIME ZONE 'Asia/Kolkata')::date), 'YYYY-MM-DD') AS transaction_date,
  e.transaction_date_explicit, e.adjustment_direction, e.corrects_entry_id, e.previous_balance_paise, e.current_balance_paise`;
function safeNumber(value: string | number): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number))
    throw new Error('Money total is outside supported integer range');
  return number;
}
function entry(row: EntryRow): LedgerEntry {
  return {
    id: row.id,
    customerId: row.customer_id,
    customerName: row.customer_name,
    kind: row.kind,
    amountPaise: safeNumber(row.amount_paise),
    note: row.note,
    createdAt: new Date(row.created_at).toISOString(),
    transactionDate: row.transaction_date,
    adjustmentDirection: row.adjustment_direction,
    correctsEntryId: row.corrects_entry_id,
    previousBalancePaise:
      row.previous_balance_paise === null ? null : safeNumber(row.previous_balance_paise),
    currentBalancePaise:
      row.current_balance_paise === null ? null : safeNumber(row.current_balance_paise),
    balanceChangePaise:
      row.kind === 'udhaar' ||
      (row.kind === 'adjustment' && row.adjustment_direction === 'increase')
        ? safeNumber(row.amount_paise)
        : -safeNumber(row.amount_paise),
  };
}

export class PostgresLedgerRepository implements LedgerRepository {
  private readonly customers: PostgresCustomerRepository;
  constructor(private readonly database: Database) {
    this.customers = new PostgresCustomerRepository(database);
  }

  async ready() {
    const result = await this.database.query<{ migrated: boolean }>(`SELECT
      to_regclass('customers') IS NOT NULL AND
      to_regclass('ledger_entries') IS NOT NULL AND
      to_regclass('ledger_request_retirements') IS NOT NULL AND
      to_regclass('schema_migrations') IS NOT NULL AS migrated`);
    if (result.rows[0]?.migrated !== true) return false;
    const latest = await this.database.query<{ migrated: boolean }>(`SELECT
      EXISTS (SELECT 1 FROM schema_migrations WHERE name = '002_customer_management.sql') AND
      EXISTS (SELECT 1 FROM schema_migrations WHERE name = '003_transaction_engine.sql') AND
      (SELECT COUNT(*) = 4 FROM information_schema.columns WHERE table_schema = current_schema()
        AND table_name = 'customers' AND column_name IN ('customer_code', 'phone_normalized', 'updated_at', 'version'))
      AND (SELECT COUNT(*) = 7 FROM information_schema.columns WHERE table_schema = current_schema()
        AND table_name = 'ledger_entries' AND column_name IN ('transaction_date', 'transaction_date_explicit', 'customer_name_snapshot', 'adjustment_direction', 'corrects_entry_id', 'previous_balance_paise', 'current_balance_paise'))
      AS migrated`);
    return latest.rows[0]?.migrated === true;
  }

  async overview(ownerId: string): Promise<Overview> {
    const result = await this.database.query<{
      outstanding_paise: string;
      today_udhaar_paise: string;
      received_paise: string;
      customer_count: string;
    }>(
      `SELECT
      COALESCE(SUM(${entryDeltaSql('e')}), 0) AS outstanding_paise,
      COALESCE(SUM(CASE WHEN e.kind = 'udhaar' AND COALESCE(e.transaction_date, (e.created_at AT TIME ZONE 'Asia/Kolkata')::date) =
        (now() AT TIME ZONE 'Asia/Kolkata')::date
        THEN e.amount_paise ELSE 0 END), 0) AS today_udhaar_paise,
      COALESCE(SUM(CASE WHEN e.kind = 'payment' AND COALESCE(e.transaction_date, (e.created_at AT TIME ZONE 'Asia/Kolkata')::date) >=
        date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date
        THEN e.amount_paise ELSE 0 END), 0) AS received_paise,
      (SELECT COUNT(*) FROM customers WHERE owner_id = $1) AS customer_count
      FROM ledger_entries e WHERE e.owner_id = $1`,
      [ownerId],
    );
    const row = result.rows[0]!;
    const recent = await this.listEntries(ownerId, { limit: 5, offset: 0 });
    return {
      summary: {
        outstandingPaise: safeNumber(row.outstanding_paise),
        todayUdhaarPaise: safeNumber(row.today_udhaar_paise),
        receivedThisMonthPaise: safeNumber(row.received_paise),
        customerCount: safeNumber(row.customer_count),
      },
      recentEntries: recent.items,
    };
  }

  async listCustomers(ownerId: string, query: CustomerQuery): Promise<Page<Customer>> {
    return this.customers.listCustomers(ownerId, query);
  }

  async createCustomer(ownerId: string, input: CreateCustomer): Promise<Customer> {
    return this.customers.createCustomer(ownerId, input);
  }

  getCustomer(ownerId: string, id: string): Promise<Customer> {
    return this.customers.getCustomer(ownerId, id);
  }
  updateCustomer(ownerId: string, id: string, input: UpdateCustomer): Promise<Customer> {
    return this.customers.updateCustomer(ownerId, id, input);
  }

  async listEntries(ownerId: string, query: EntryQuery): Promise<Page<LedgerEntry>> {
    const values = [ownerId, query.customerId ?? null, query.kind ?? null];
    const count = await this.database.query<{ total: string }>(
      'SELECT COUNT(*) AS total FROM ledger_entries WHERE owner_id = $1 AND ($2::uuid IS NULL OR customer_id = $2) AND ($3::text IS NULL OR kind = $3)',
      values,
    );
    const result = await this.database.query<EntryRow>(
      `SELECT ${entryColumns} FROM ledger_entries e
      JOIN customers c ON c.id = e.customer_id AND c.owner_id = e.owner_id
      WHERE e.owner_id = $1 AND ($2::uuid IS NULL OR e.customer_id = $2) AND ($3::text IS NULL OR e.kind = $3)
      ORDER BY e.created_at DESC, e.id DESC LIMIT $4 OFFSET $5`,
      [...values, query.limit, query.offset],
    );
    return {
      items: result.rows.map(entry),
      total: safeNumber(count.rows[0]!.total),
      limit: query.limit,
      offset: query.offset,
    };
  }

  async getEntry(ownerId: string, id: string): Promise<LedgerEntry> {
    const result = await this.database.query<EntryRow>(
      `SELECT ${entryColumns} FROM ledger_entries e JOIN customers c ON c.id = e.customer_id AND c.owner_id = e.owner_id
      WHERE e.owner_id = $1 AND e.id = $2`,
      [ownerId, id],
    );
    if (!result.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Transaction not found.');
    return entry(result.rows[0]);
  }

  async createEntry(ownerId: string, input: CreateEntry, key: string) {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await this.lockRequestKey(client, ownerId, key);
      // Serialize financial writes for this customer before checking the current balance.
      const locked = await client.query<{ id: string; name: string }>(
        'SELECT id, name FROM customers WHERE id = $1 AND owner_id = $2 FOR UPDATE',
        [input.customerId, ownerId],
      );
      if (!locked.rows.length) throw new ApiError(404, 'NOT_FOUND', 'Customer not found.');
      const retired = await this.findRetiredRequest(client, ownerId, key);
      if (retired)
        throw new ApiError(
          409,
          'REQUEST_RETIRED',
          'This request was confirmed as not saved and its key has been retired.',
        );
      const priorRecord = await this.findIdempotentEntry(client, ownerId, key);
      const prior = priorRecord?.entry;
      if (prior) {
        if (
          prior.customerId !== input.customerId.toLowerCase() ||
          prior.kind !== input.kind ||
          prior.amountPaise !== input.amountPaise ||
          prior.note !== (input.note ?? null) ||
          prior.adjustmentDirection !== (input.adjustmentDirection ?? null) ||
          prior.correctsEntryId !== (input.correctsEntryId?.toLowerCase() ?? null) ||
          priorRecord!.dateExplicit !== (input.transactionDate !== undefined) ||
          (input.transactionDate !== undefined && prior.transactionDate !== input.transactionDate)
        ) {
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'This request key was already used for a different entry.',
          );
        }
        await client.query('COMMIT');
        return { entry: prior, replayed: true };
      }
      if (input.kind === 'adjustment') {
        const reference = await client.query(
          'SELECT id FROM ledger_entries WHERE id = $1 AND owner_id = $2 AND customer_id = $3',
          [input.correctsEntryId, ownerId, input.customerId],
        );
        if (!reference.rows.length)
          throw new ApiError(
            404,
            'NOT_FOUND',
            'The original transaction was not found for this customer.',
          );
      }
      const balance = await client.query<{ balance: string }>(
        `SELECT COALESCE(SUM(${entryDeltaSql('e')}), 0) AS balance
        FROM ledger_entries e WHERE e.owner_id = $1 AND e.customer_id = $2`,
        [ownerId, input.customerId],
      );
      const previousBalance = safeNumber(balance.rows[0]!.balance);
      const delta =
        input.kind === 'udhaar' ||
        (input.kind === 'adjustment' && input.adjustmentDirection === 'increase')
          ? input.amountPaise
          : -input.amountPaise;
      const currentBalance = safeNumber(previousBalance + delta);
      if (currentBalance < 0)
        throw new ApiError(
          409,
          'INSUFFICIENT_BALANCE',
          'This decrease exceeds the customer’s outstanding udhaar.',
        );
      await client.query(
        `INSERT INTO ledger_entries (id, owner_id, customer_id, kind, amount_paise, note, idempotency_key,
          transaction_date, adjustment_direction, corrects_entry_id, previous_balance_paise, current_balance_paise, transaction_date_explicit, customer_name_snapshot, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, clock_timestamp())`,
        [
          randomUUID(),
          ownerId,
          input.customerId,
          input.kind,
          input.amountPaise,
          input.note ?? null,
          key,
          input.transactionDate ?? todayIstDate(),
          input.adjustmentDirection ?? null,
          input.correctsEntryId ?? null,
          previousBalance,
          currentBalance,
          input.transactionDate !== undefined,
          locked.rows[0]!.name,
        ],
      );
      const created = (await this.findIdempotentEntry(client, ownerId, key))!.entry;
      await client.query('COMMIT');
      return { entry: created, replayed: false };
    } catch (error) {
      await client.query('ROLLBACK');
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ApiError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'This request key was already used for a different entry.',
        );
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async reconcileEntry(
    ownerId: string,
    customerId: string,
    key: string,
  ): Promise<EntryReconciliation> {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await this.lockRequestKey(client, ownerId, key);
      const owned = await client.query(
        'SELECT id FROM customers WHERE id = $1 AND owner_id = $2 FOR UPDATE',
        [customerId, ownerId],
      );
      if (!owned.rows.length) throw new ApiError(404, 'NOT_FOUND', 'Customer not found.');
      const saved = await this.findIdempotentEntry(client, ownerId, key);
      if (saved) {
        if (saved.entry.customerId !== customerId.toLowerCase())
          throw new ApiError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'This request key belongs to a different customer.',
          );
        await client.query('COMMIT');
        return { status: 'saved', entry: saved.entry };
      }
      const retired = await this.findRetiredRequest(client, ownerId, key);
      if (retired && retired.customer_id !== customerId.toLowerCase())
        throw new ApiError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'This request key belongs to a different customer.',
        );
      if (!retired)
        await client.query(
          'INSERT INTO ledger_request_retirements (owner_id, idempotency_key, customer_id) VALUES ($1, $2, $3)',
          [ownerId, key, customerId],
        );
      await client.query('COMMIT');
      return { status: 'not_saved' };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private lockRequestKey(sql: SqlExecutor, ownerId: string, key: string) {
    // UUID casts canonicalize case before hashing, so equivalent UUID strings share the lock.
    return sql.query(
      "SELECT pg_advisory_xact_lock(hashtextextended('chotu-entry:' || ($1::uuid)::text || ':' || ($2::uuid)::text, 0))",
      [ownerId, key],
    );
  }

  private async findRetiredRequest(sql: SqlExecutor, ownerId: string, key: string) {
    const result = await sql.query<{ customer_id: string }>(
      'SELECT customer_id FROM ledger_request_retirements WHERE owner_id = $1 AND idempotency_key = $2',
      [ownerId, key],
    );
    return result.rows[0];
  }

  private async findIdempotentEntry(sql: SqlExecutor, ownerId: string, key: string) {
    const result = await sql.query<EntryRow>(
      `SELECT ${entryColumns} FROM ledger_entries e
      JOIN customers c ON c.id = e.customer_id AND c.owner_id = e.owner_id
      WHERE e.owner_id = $1 AND e.idempotency_key = $2`,
      [ownerId, key],
    );
    return result.rows[0]
      ? { entry: entry(result.rows[0]), dateExplicit: result.rows[0].transaction_date_explicit }
      : null;
  }
}
