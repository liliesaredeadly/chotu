import type { FastifyInstance } from 'fastify';
import type { LedgerService } from './service.js';

export function ledgerRoutes(app: FastifyInstance, service: LedgerService) {
  app.get('/overview', (request) => service.overview(request.userId));
  app.get('/entries', (request) => service.entries(request.userId, request.query));
  app.get('/entries/:id', (request) => service.getEntry(request.userId, request.params));
  app.post('/entries/reconcile', (request) => service.reconcileEntry(request.userId, request.body));
  app.post('/entries', async (request, reply) => {
    const result = await service.createEntry(
      request.userId,
      request.body,
      request.headers['idempotency-key'],
    );
    return reply.code(result.replayed ? 200 : 201).send(result.entry);
  });
}
