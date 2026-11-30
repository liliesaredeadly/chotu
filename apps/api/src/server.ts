import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { createDatabase } from './db/database.js';
import { PostgresLedgerRepository } from './modules/ledger/repository.js';

const config = readConfig();
const database = createDatabase(config);
const app = buildApp({
  config,
  repository: database ? new PostgresLedgerRepository(database) : undefined,
});
app.addHook('onClose', async () => {
  await database?.end();
});

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  const timer = setTimeout(() => process.exit(1), 10_000).unref();
  await app.close();
  clearTimeout(timer);
}
process.on('SIGINT', () => {
  void shutdown();
});
process.on('SIGTERM', () => {
  void shutdown();
});

try {
  await app.listen({ port: config.port, host: config.host });
} catch {
  app.log.error('Unable to start API. Check host, port and environment configuration.');
  await app.close();
  process.exitCode = 1;
}
