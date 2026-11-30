import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OpenAiAssistantProvider } from '../src/modules/assistant/provider.js';
import { ApiError } from '../src/errors.js';

const config = {
  openAiKey: 'server-test-key',
  understandingModel: 'gpt-4.1-mini',
  transcriptionModel: 'gpt-transcribe',
};
const extraction = {
  customerName: 'Ramesh',
  kind: 'payment',
  amountRupees: '500.29',
  description: null,
  transactionDate: null,
  language: 'en',
  confidence: 0.95,
  multipleTransactions: false,
};
const result = () =>
  Response.json({
    status: 'completed',
    output: [
      { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(extraction) }] },
    ],
  });

test('the real adapter sends bounded strict read-only extraction requests without customer balances', async () => {
  const adapter = new OpenAiAssistantProvider(config, async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer server-test-key');
    const payload = JSON.parse(String(options?.body));
    assert.equal(payload.store, false);
    assert.equal(payload.text.format.type, 'json_schema');
    assert.equal(payload.text.format.strict, true);
    assert.equal(payload.tools, undefined);
    assert.equal(payload.max_output_tokens, 1200);
    assert.equal(payload.input[0].content[0].text, 'Ramesh paid 500.29');
    assert.equal(JSON.stringify(payload).includes('balancePaise'), false);
    return result();
  });
  assert.deepEqual(await adapter.extract('Ramesh paid 500.29', 'en', '2026-11-29'), extraction);
});

test('transcription uploads original audio with current multilingual language hints', async () => {
  const adapter = new OpenAiAssistantProvider(config, async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
    assert.ok(options?.body instanceof FormData);
    const body = options.body;
    assert.equal(body.get('model'), 'gpt-transcribe');
    assert.deepEqual(body.getAll('languages[]'), ['hi', 'en']);
    assert.equal(body.get('language'), null);
    assert.equal((body.get('file') as Blob).size, 3);
    assert.equal(new Headers(options.headers).get('Content-Type'), null);
    return Response.json({
      text: 'रमेश paid five hundred',
      languages: [{ code: 'hi' }, { code: 'en' }],
    });
  });
  assert.deepEqual(await adapter.transcribe(new Uint8Array([1, 2, 3]), 'audio/webm', 'hinglish'), {
    text: 'रमेश paid five hundred',
    language: 'hinglish',
  });
});

test('provider absence, refusal, transport errors and malformed bodies never simulate success', async () => {
  const absent = new OpenAiAssistantProvider({ ...config, openAiKey: undefined }, async () => {
    throw Error('must not call');
  });
  await assert.rejects(() => absent.extract('command', 'en', '2026-11-29'), {
    code: 'AI_NOT_CONFIGURED',
  });
  for (const [reply, code] of [
    [() => new Response('private provider error', { status: 429 }), 'AI_RATE_LIMITED'],
    [() => new Response('private provider error', { status: 500 }), 'AI_UNAVAILABLE'],
    [
      () =>
        Response.json({
          status: 'completed',
          output: [{ content: [{ type: 'refusal', refusal: 'private refusal detail' }] }],
        }),
      'AI_REFUSED',
    ],
    [() => new Response('{malformed'), 'AI_RESPONSE_INVALID'],
    [() => new Response('x'.repeat(65 * 1024)), 'AI_RESPONSE_INVALID'],
    [() => Response.json({ status: 'incomplete', output: [] }), 'AI_RESPONSE_INVALID'],
  ] as const) {
    const adapter = new OpenAiAssistantProvider(config, async () => reply());
    await assert.rejects(
      () => adapter.extract('command', 'bn', '2026-11-29'),
      (error: unknown) => {
        assert.equal(
          typeof error === 'object' && error !== null && 'code' in error && error.code,
          code,
        );
        assert.equal(String(error).includes('private'), false);
        return true;
      },
    );
  }
  const unavailable = new OpenAiAssistantProvider(config, async () => {
    throw Error('server-test-key');
  });
  await assert.rejects(() => unavailable.transcribe(new Uint8Array([1]), 'audio/wav', 'hi'), {
    code: 'AI_UNAVAILABLE',
  });
  const silent = new OpenAiAssistantProvider(config, async () => Response.json({ text: '   ' }));
  await assert.rejects(() => silent.transcribe(new Uint8Array([1]), 'audio/wav', 'bn'), {
    code: 'TRANSCRIPTION_EMPTY',
  });
});

const assistantRequests = [
  (adapter: OpenAiAssistantProvider) => adapter.extract('Ramesh paid 500', 'en', '2026-11-29'),
  (adapter: OpenAiAssistantProvider) => adapter.transcribe(new Uint8Array([1]), 'audio/wav', 'hi'),
];

test('quota exhaustion in either provider error type or code requires account attention for both AI operations', async () => {
  const quotaErrors = [
    { type: 'insufficient_quota', code: 'other' },
    ...[
      'insufficient_quota',
      'credit_balance_exhausted',
      'billing_hard_limit_reached',
      'billing_not_active',
      'organization_spend_limit_exceeded',
      'project_spend_limit_exceeded',
      'organization_usage_limit_exceeded',
      'usage_limit_reached',
    ].map((code) => ({ type: 'other', code })),
  ];
  for (const request of assistantRequests) {
    for (const error of quotaErrors) {
      const adapter = new OpenAiAssistantProvider(config, async () =>
        Response.json(
          { error: { ...error, message: 'private provider detail server-test-key' } },
          { status: 429 },
        ),
      );
      await assert.rejects(request(adapter), (failure: unknown) => {
        assert.ok(failure instanceof ApiError);
        assert.equal(failure.statusCode, 503);
        assert.equal(failure.code, 'AI_QUOTA_EXCEEDED');
        assert.match(failure.message, /credit|billing|usage/i);
        assert.match(failure.message, /manual/i);
        assert.doesNotMatch(failure.message, /private|server-test-key/);
        return true;
      });
    }
  }
});

test('temporary provider rate limits remain retryable without leaking upstream messages', async () => {
  for (const request of assistantRequests) {
    const adapter = new OpenAiAssistantProvider(config, async () =>
      Response.json(
        {
          error: { type: 'requests', code: 'rate_limit_exceeded', message: 'private limit detail' },
        },
        { status: 429 },
      ),
    );
    await assert.rejects(request(adapter), (failure: unknown) => {
      assert.ok(failure instanceof ApiError);
      assert.equal(failure.statusCode, 429);
      assert.equal(failure.code, 'AI_RATE_LIMITED');
      assert.doesNotMatch(failure.message, /private/);
      return true;
    });
  }
});

test('unreadable rate-limit errors fall back safely and oversized bodies are cancelled at the bound', async () => {
  for (const request of assistantRequests) {
    for (const body of ['{private malformed', 'null', '{"error":null}', '{"error":"private"}']) {
      const adapter = new OpenAiAssistantProvider(
        config,
        async () => new Response(body, { status: 429 }),
      );
      await assert.rejects(request(adapter), (failure: unknown) => {
        assert.ok(failure instanceof ApiError);
        assert.equal(failure.statusCode, 429);
        assert.equal(failure.code, 'AI_RATE_LIMITED');
        assert.doesNotMatch(failure.message, /private/);
        return true;
      });
    }
    let cancelled = false;
    let chunksRead = 0;
    const adapter = new OpenAiAssistantProvider(
      config,
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(controller) {
              chunksRead++;
              controller.enqueue(new TextEncoder().encode('x'.repeat(32 * 1024)));
              if (chunksRead === 6) controller.close();
            },
            cancel() {
              cancelled = true;
            },
          }),
          { status: 429 },
        ),
    );
    await assert.rejects(request(adapter), (failure: unknown) => {
      assert.ok(failure instanceof ApiError);
      assert.equal(failure.statusCode, 429);
      assert.equal(failure.code, 'AI_RATE_LIMITED');
      return true;
    });
    assert.equal(cancelled, true);
    assert.ok(chunksRead > 0 && chunksRead <= 4);
  }
});

test('quota-shaped bodies on unrelated HTTP statuses are not parsed as quota failures', async () => {
  let read = false;
  let cancelled = false;
  const adapter = new OpenAiAssistantProvider(
    config,
    async () =>
      new Response(
        new ReadableStream<Uint8Array>(
          {
            pull(controller) {
              read = true;
              controller.enqueue(
                new TextEncoder().encode('{"error":{"type":"insufficient_quota"}}'),
              );
            },
            cancel() {
              cancelled = true;
            },
          },
          { highWaterMark: 0 },
        ),
        { status: 500 },
      ),
  );
  await assert.rejects(adapter.transcribe(new Uint8Array([1]), 'audio/wav', 'hi'), {
    statusCode: 503,
    code: 'AI_UNAVAILABLE',
  });
  assert.equal(read, false);
  assert.equal(cancelled, true);
});
