import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../../errors.js';
import type { AssistantProvider } from './provider.js';
import { AssistantService, voiceLanguage } from './service.js';

const MAX_AUDIO = 4 * 1024 * 1024;
const audioTypes = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg'];
const query = z.strictObject({ language: voiceLanguage });
export async function assistantRoutes(
  app: FastifyInstance,
  service: AssistantService | undefined,
  provider: AssistantProvider,
) {
  app.addContentTypeParser(
    audioTypes,
    { parseAs: 'buffer', bodyLimit: MAX_AUDIO },
    (_request, body, done) => done(null, body),
  );
  app.get('/assistant/status', async () => ({
    understanding: provider.configured && Boolean(service),
    transcription: provider.configured,
  }));
  app.post(
    '/assistant/understand',
    {
      config: {
        rateLimit: {
          hook: 'preHandler',
          keyGenerator: (request) => `understand:${request.userId}`,
          max: 20,
          timeWindow: '1 minute',
        },
      },
    },
    async (request) => {
      if (!service)
        throw new ApiError(503, 'DB_NOT_CONFIGURED', 'The database has not been configured.');
      return service.understand(request.userId, request.body);
    },
  );
  app.post(
    '/assistant/transcribe',
    {
      bodyLimit: MAX_AUDIO,
      config: {
        rateLimit: {
          hook: 'preHandler',
          keyGenerator: (request) => `transcribe:${request.userId}`,
          max: 12,
          timeWindow: '1 minute',
        },
      },
    },
    async (request) => {
      const { language } = query.parse(request.query);
      const mime = request.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
      if (
        !mime ||
        !audioTypes.includes(mime) ||
        !Buffer.isBuffer(request.body) ||
        !request.body.byteLength
      )
        throw new ApiError(400, 'INVALID_AUDIO', 'Send a non-empty supported audio recording.');
      return provider.transcribe(request.body, mime, language);
    },
  );
}
