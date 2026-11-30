import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import type { Database } from '../src/db/database.js';
import { exerciseLedger } from './ledger-suite.js';

test('native PostgreSQL enforces ledger isolation and concurrent payment/idempotency locking', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL,
    'TEST_DATABASE_URL is required; use a dedicated test database.',
  );
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.match(url.protocol, /^postgres(?:ql)?:$/);
  const ssl = process.env.DATABASE_SSL === 'require' ? { rejectUnauthorized: true } : false;
  const admin = new pg.Pool({ connectionString: url.toString(), ssl });
  const schema = `chotu_test_${randomUUID().replaceAll('-', '')}`;
  // The generated identifier contains only an invariant prefix and UUID hex.
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new pg.Pool({
    connectionString: url.toString(),
    ssl,
    options: `-c search_path=${schema}`,
    max: 5,
  });
  try {
    await exerciseLedger(pool as unknown as Database, true);
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
});
