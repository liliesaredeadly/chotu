import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transcribeAudio } from '../src/features/voice/upload';
import { ApiError } from '../src/lib/api';

test('audio upload authenticates a bounded recording and only asks for transcription', async () => {
  const original = globalThis.fetch;
  const audio = new Blob(['recorded speech'], { type: 'audio/webm;codecs=opus' });
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/v1/assistant/transcribe?language=hinglish');
    assert.equal(options?.method, 'POST');
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer session-token');
    assert.equal(new Headers(options?.headers).get('Content-Type'), 'audio/webm;codecs=opus');
    assert.equal(options?.body, audio);
    return new Response(
      JSON.stringify({ text: 'Ramesh ko 500 rupaye ka samaan udhaar diya', language: 'hinglish' }),
    );
  };
  try {
    assert.match((await transcribeAudio(audio, 'session-token', 'hinglish')).text, /Ramesh/);
  } finally {
    globalThis.fetch = original;
  }
});

test('network errors never generate a fake transcript and empty recordings never reach a provider', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new TypeError('Offline');
  };
  try {
    await assert.rejects(
      transcribeAudio(new Blob(), 'token', 'hi'),
      (error: unknown) => error instanceof ApiError && error.code === 'AUDIO_EMPTY',
    );
    assert.equal(calls, 0);
    await assert.rejects(
      transcribeAudio(new Blob(['audio']), 'token', 'bn'),
      (error: unknown) => error instanceof ApiError && error.code === 'TRANSCRIPTION_UNAVAILABLE',
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
  }
});
