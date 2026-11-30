import { randomUUID } from 'node:crypto';
import Fastify, { LogController } from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import type { Readiness } from '@chotu/contracts';
import { createJwtVerifier, type TokenVerifier } from './auth.js';
import type { Config } from './config.js';
import { ApiError, installErrorHandler } from './errors.js';
import type { LedgerRepository } from './modules/ledger/repository.js';
import { LedgerService } from './modules/ledger/service.js';
import { ledgerRoutes } from './modules/ledger/routes.js';
import { customerRoutes } from './modules/customers/routes.js';
import { CustomerService } from './modules/customers/service.js';
import { AssistantService } from './modules/assistant/service.js';
import { assistantRoutes } from './modules/assistant/routes.js';
import { OpenAiAssistantProvider, type AssistantProvider } from './modules/assistant/provider.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

interface AppDependencies {
  config: Config;
  repository?: LedgerRepository;
  verifyToken?: TokenVerifier;
  assistantProvider?: AssistantProvider;
}

export function buildApp({ config, repository, verifyToken, assistantProvider }: AppDependencies) {
  const app = Fastify({
    bodyLimit: 16 * 1024,
    requestTimeout: 15_000,
    connectionTimeout: 20_000,
    genReqId: () => randomUUID(),
    logController: new LogController({ disableRequestLogging: true }),
    logger: { level: config.logLevel, redact: ['req.headers.authorization', 'req.headers.cookie'] },
    trustProxy: false,
  });
  installErrorHandler(app);
  app.register(helmet);
  app.register(rateLimit, {
    max: 600,
    timeWindow: '1 minute',
    errorResponseBuilder: () =>
      new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please wait and try again.'),
  });
  app.decorateRequest('userId', '');
  app.addHook('onSend', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.get('/health/live', async () => ({ status: 'ok' }));
  app.get('/health/ready', async (_request, reply) => {
    let database: Readiness['checks']['database'] = repository ? 'unavailable' : 'not_configured';
    if (repository) {
      try {
        if (await repository.ready()) database = 'ok';
      } catch {
        /* Readiness does not disclose provider details. */
      }
    }
    const auth = config.supabaseUrl ? 'configured' : 'not_configured';
    const ready = database === 'ok' && auth === 'configured';
    const response: Readiness = {
      status: ready ? 'ready' : 'not_ready',
      checks: { database, auth },
    };
    return reply.code(ready ? 200 : 503).send(response);
  });

  const verifier =
    verifyToken ?? (config.supabaseUrl ? createJwtVerifier(config.supabaseUrl) : undefined);
  app.register(
    async (protectedApp) => {
      protectedApp.addHook('preHandler', async (request) => {
        if (!verifier)
          throw new ApiError(503, 'AUTH_NOT_CONFIGURED', 'Sign-in is not configured yet.');
        const match = /^Bearer ([^\s]+)$/.exec(request.headers.authorization ?? '');
        if (!match?.[1]) throw new ApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
        try {
          request.userId = (await verifier(match[1])).id;
        } catch (error) {
          const code =
            typeof error === 'object' && error !== null && 'code' in error
              ? String(error.code)
              : '';
          if (
            ['ERR_JWKS_TIMEOUT', 'ERR_JOSE_GENERIC'].includes(code) ||
            error instanceof TypeError
          ) {
            throw new ApiError(
              503,
              'SERVICE_UNAVAILABLE',
              'Sign-in verification is unavailable. Please try again shortly.',
            );
          }
          throw new ApiError(
            401,
            'UNAUTHORIZED',
            'Your session has expired or is invalid. Please sign in again.',
          );
        }
      });
      protectedApp.get('/me', async (request) => ({ id: request.userId }));
      protectedApp.register(async (assistantApp) => {
        const provider = assistantProvider ?? new OpenAiAssistantProvider(config);
        await assistantRoutes(
          assistantApp,
          repository ? new AssistantService(repository, provider) : undefined,
          provider,
        );
      });
      protectedApp.register(async (dataApp) => {
        dataApp.addHook('preHandler', async () => {
          if (!repository)
            throw new ApiError(503, 'DB_NOT_CONFIGURED', 'The database is not configured yet.');
        });
        if (repository) {
          ledgerRoutes(dataApp, new LedgerService(repository));
          customerRoutes(dataApp, new CustomerService(repository));
        } else {
          dataApp.get('/overview', async () => undefined);
          for (const url of ['/customers', '/entries'])
            dataApp.route({ method: ['GET', 'POST'], url, handler: async () => undefined });
          dataApp.route({
            method: ['GET', 'PATCH'],
            url: '/customers/:id',
            handler: async () => undefined,
          });
          dataApp.get('/customers/:id/entries', async () => undefined);
          dataApp.get('/entries/:id', async () => undefined);
          dataApp.post('/entries/reconcile', async () => undefined);
        }
      });
    },
    { prefix: '/v1' },
  );
  return app;
}
