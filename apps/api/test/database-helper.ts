import { PGlite } from '@electric-sql/pglite';
import type { Database, QueryResult } from '../src/db/database.js';

/** PGlite runs PostgreSQL itself in WASM; one connection serializes transactions. */
export async function embeddedDatabase(): Promise<Database> {
  const pg = new PGlite();
  await pg.waitReady;
  let queue = Promise.resolve();
  const acquire = async () => {
    let release!: () => void;
    const prior = queue;
    queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prior;
    return release;
  };
  async function query<Row>(sql: string, values?: unknown[]): Promise<QueryResult<Row>> {
    const result = values?.length ? await pg.query(sql, values) : (await pg.exec(sql)).at(-1);
    if (!result) return { rows: [], rowCount: 0 };
    return { rows: result.rows as Row[], rowCount: result.affectedRows ?? result.rows.length };
  }
  return {
    async query<Row>(sql: string, values?: unknown[]) {
      const release = await acquire();
      try {
        return await query<Row>(sql, values);
      } finally {
        release();
      }
    },
    async connect() {
      const release = await acquire();
      return { query, release };
    },
    async end() {
      await queue;
      await pg.close();
    },
  };
}
