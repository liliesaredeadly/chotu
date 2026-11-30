import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function installErrorHandler(app: FastifyInstance) {
  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'This API route does not exist.',
        requestId: request.id,
      },
    }),
  );
  app.setErrorHandler((error, request, reply) => {
    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'The request could not be completed. Please try again.';
    if (error instanceof ApiError) {
      status = error.statusCode;
      code = error.code;
      message = error.message;
    } else if (error instanceof ZodError) {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Check the request fields and try again.';
    } else if (
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode < 500
    ) {
      status = error.statusCode;
      code =
        status === 429 ? 'RATE_LIMITED' : status === 413 ? 'PAYLOAD_TOO_LARGE' : 'VALIDATION_ERROR';
      message =
        status === 429
          ? 'Too many requests. Please wait and try again.'
          : 'The request is invalid.';
    } else if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', '57P01', '53300'].includes(String(error.code))
    ) {
      status = 503;
      code = 'SERVICE_UNAVAILABLE';
      message = 'The database is unavailable. Please try again shortly.';
    }
    // Do not log raw provider/database errors: they may include credentials or customer values.
    if (status >= 500) request.log.error({ code, requestId: request.id }, 'Request failed');
    reply.code(status).send({ error: { code, message, requestId: request.id } });
  });
}
