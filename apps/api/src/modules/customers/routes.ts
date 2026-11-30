import type { FastifyInstance } from 'fastify';
import type { CustomerService } from './service.js';

export function customerRoutes(app: FastifyInstance, service: CustomerService) {
  app.get('/customers', (request) => service.list(request.userId, request.query));
  app.post('/customers', async (request, reply) =>
    reply.code(201).send(await service.create(request.userId, request.body)),
  );
  app.get('/customers/:id', (request) => service.get(request.userId, request.params));
  app.patch('/customers/:id', (request) =>
    service.update(request.userId, request.params, request.body),
  );
  app.get('/customers/:id/entries', (request) =>
    service.history(request.userId, request.params, request.query),
  );
}
