import { randomUUID } from 'node:crypto';
import { normalizeIndianMobile } from '@chotu/contracts';
import type {
  CreateCustomer,
  Customer,
  CustomerBalanceFilter,
  Page,
  UpdateCustomer,
} from '@chotu/contracts';
import type { Database } from '../../db/database.js';
import { ApiError } from '../../errors.js';
import { entryDeltaSql } from '../ledger/balance-sql.js';

export interface CustomerQuery {
  limit: number;
  offset: number;
  search?: string;
  balance?: CustomerBalanceFilter;
}
export interface CustomerRepository {
  listCustomers(ownerId: string, query: CustomerQuery): Promise<Page<Customer>>;
  createCustomer(ownerId: string, input: CreateCustomer): Promise<Customer>;
  getCustomer(ownerId: string, id: string): Promise<Customer>;
  updateCustomer(ownerId: string, id: string, input: UpdateCustomer): Promise<Customer>;
}
interface CustomerRow {
  id: string;
  customer_code: string;
  name: string;
  phone: string | null;
  balance_paise: string | number;
  last_transaction_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  version: number;
}
const columns = 'c.id, c.customer_code, c.name, c.phone, c.created_at, c.updated_at, c.version';
const ledgerSummary = `LEFT JOIN LATERAL (
  SELECT COALESCE(SUM(${entryDeltaSql('e')}), 0) AS balance_paise, MAX(e.created_at) AS last_transaction_at
  FROM ledger_entries e WHERE e.customer_id = c.id AND e.owner_id = c.owner_id
) ledger ON true`;
const ledgerColumns = 'ledger.balance_paise, ledger.last_transaction_at';

function customer(row: CustomerRow): Customer {
  const amount = Number(row.balance_paise);
  if (!Number.isSafeInteger(amount))
    throw new Error('Money total is outside supported integer range');
  return {
    id: row.id,
    customerCode: row.customer_code,
    name: row.name,
    phone: row.phone,
    balancePaise: amount,
    lastTransactionAt:
      row.last_transaction_at === null ? null : new Date(row.last_transaction_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    version: row.version,
  };
}

function duplicate(error: unknown): never {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505' &&
    'constraint' in error
  ) {
    if (error.constraint === 'customers_owner_phone_key')
      throw new ApiError(
        409,
        'DUPLICATE_PHONE',
        'A customer with this mobile number already exists in your shop.',
      );
    if (error.constraint === 'customers_owner_code_key')
      throw new ApiError(
        409,
        'DUPLICATE_CUSTOMER_CODE',
        'This customer code is already used in your shop.',
      );
  }
  throw error;
}

export class PostgresCustomerRepository implements CustomerRepository {
  constructor(private readonly database: Database) {}

  async listCustomers(ownerId: string, query: CustomerQuery): Promise<Page<Customer>> {
    const search = query.search ?? '';
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const namePattern = `%${search
      .normalize('NFKC')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[\\%_]/g, '\\$&')}%`;
    const mobile = normalizeIndianMobile(search);
    const digits = search.replace(/[\s()+-]/g, '');
    const phonePattern = /^\d{3,12}$/.test(digits) ? `%${digits}%` : null;
    const balanceCondition =
      query.balance === 'outstanding'
        ? ' AND ledger.balance_paise > 0'
        : query.balance === 'settled'
          ? ' AND ledger.balance_paise = 0'
          : '';
    const condition = `c.owner_id = $1 AND (c.name ILIKE $2 OR regexp_replace(normalize(c.name, NFKC), '[[:space:]]+', ' ', 'g') ILIKE $5 OR c.customer_code ILIKE $2 OR c.id::text ILIKE $2 OR c.phone_normalized ILIKE $2 OR ($3::text IS NOT NULL AND c.phone_normalized = $3) OR ($4::text IS NOT NULL AND c.phone_normalized LIKE $4))${balanceCondition}`;
    const values = [ownerId, pattern, mobile, phonePattern, namePattern];
    const count = await this.database.query<{ total: string }>(
      `SELECT COUNT(*) AS total FROM customers c ${balanceCondition ? ledgerSummary : ''} WHERE ${condition}`,
      values,
    );
    const rows = await this.database.query<CustomerRow>(
      `SELECT ${columns}, ${ledgerColumns} FROM customers c ${ledgerSummary} WHERE ${condition} ORDER BY c.created_at DESC, c.id DESC LIMIT $6 OFFSET $7`,
      [...values, query.limit, query.offset],
    );
    return {
      items: rows.rows.map(customer),
      total: Number(count.rows[0]!.total),
      limit: query.limit,
      offset: query.offset,
    };
  }

  async createCustomer(ownerId: string, input: CreateCustomer): Promise<Customer> {
    const id = randomUUID();
    const code =
      input.customerCode ?? `C-${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
    try {
      const result = await this.database.query<CustomerRow>(
        `INSERT INTO customers (id, owner_id, name, phone, customer_code) VALUES ($1, $2, $3, $4, $5)
        RETURNING id, customer_code, name, phone, created_at, updated_at, version, 0 AS balance_paise, NULL::timestamptz AS last_transaction_at`,
        [id, ownerId, input.name, input.phone, code],
      );
      return customer(result.rows[0]!);
    } catch (error) {
      return duplicate(error);
    }
  }

  async getCustomer(ownerId: string, id: string): Promise<Customer> {
    const result = await this.database.query<CustomerRow>(
      `SELECT ${columns}, ${ledgerColumns} FROM customers c ${ledgerSummary} WHERE c.id = $1 AND c.owner_id = $2`,
      [id, ownerId],
    );
    if (!result.rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Customer not found.');
    return customer(result.rows[0]);
  }

  async updateCustomer(ownerId: string, id: string, input: UpdateCustomer): Promise<Customer> {
    try {
      const result = await this.database.query<CustomerRow>(
        `WITH changed AS (
          UPDATE customers SET name = $3, phone = $4, customer_code = $5, updated_at = now(), version = version + 1
          WHERE id = $1 AND owner_id = $2 AND version = $6 RETURNING *
        ) SELECT ${columns}, ${ledgerColumns} FROM changed c ${ledgerSummary}`,
        [id, ownerId, input.name, input.phone, input.customerCode, input.version],
      );
      if (result.rows[0]) return customer(result.rows[0]);
      await this.getCustomer(ownerId, id);
      throw new ApiError(
        409,
        'CUSTOMER_VERSION_CONFLICT',
        'This customer was changed elsewhere. Reload the profile before saving.',
      );
    } catch (error) {
      return duplicate(error);
    }
  }
}
