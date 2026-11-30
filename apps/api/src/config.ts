import { z } from 'zod';

const optionalString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().optional(),
);
const schema = z.object({
  DATABASE_URL: optionalString.refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        /^postgres(?:ql)?:$/.test(url.protocol) &&
        Boolean(url.hostname) &&
        ![...url.searchParams.keys()].some((key) => /^(ssl|uselibpqcompat)/i.test(key))
      );
    } catch {
      return false;
    }
  }, 'DATABASE_URL must use PostgreSQL; configure TLS with DATABASE_SSL, not URL parameters'),
  DATABASE_SSL: z.enum(['disable', 'require']).default('disable'),
  SUPABASE_URL: optionalString.refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        url.protocol === 'https:' &&
        url.pathname === '/' &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, 'SUPABASE_URL must be an HTTPS project origin'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default('127.0.0.1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  OPENAI_API_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().trim().min(1).max(1024).regex(/^\S+$/).optional(),
  ),
  OPENAI_UNDERSTANDING_MODEL: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9._:-]+$/)
    .default('gpt-4.1-mini'),
  OPENAI_TRANSCRIPTION_MODEL: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9._:-]+$/)
    .default('gpt-transcribe'),
});

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    // Only field names are emitted: malformed environment values may contain secrets.
    throw new Error(
      `Invalid environment configuration: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`,
    );
  }
  return {
    databaseUrl: parsed.data.DATABASE_URL,
    databaseSsl: parsed.data.DATABASE_SSL,
    supabaseUrl: parsed.data.SUPABASE_URL ? new URL(parsed.data.SUPABASE_URL).origin : undefined,
    port: parsed.data.PORT,
    host: parsed.data.HOST,
    logLevel: parsed.data.LOG_LEVEL,
    openAiKey: parsed.data.OPENAI_API_KEY,
    understandingModel: parsed.data.OPENAI_UNDERSTANDING_MODEL,
    transcriptionModel: parsed.data.OPENAI_TRANSCRIPTION_MODEL,
  };
}

export type Config = ReturnType<typeof readConfig>;
