import pg from 'pg';
import type { Config } from '../config.js';

export interface QueryResult<Row> {
  rows: Row[];
  rowCount: number | null;
}
export interface SqlExecutor {
  query<Row = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}
export interface SqlClient extends SqlExecutor {
  release(): void;
}
export interface Database extends SqlExecutor {
  connect(): Promise<SqlClient>;
  end(): Promise<void>;
}

export function createDatabase(config: Config): Database | undefined {
  if (!config.databaseUrl) return undefined;
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl: config.databaseSsl === 'require' ? { rejectUnauthorized: true } : false,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
    application_name: 'chotu-api',
  });
  // Idle connections may fail during provider restarts; active queries still reject normally.
  pool.on('error', () => {
    process.stderr.write('Database idle connection error\n');
  });
  return pool as unknown as Database;
}
