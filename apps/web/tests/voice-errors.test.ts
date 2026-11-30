import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../src/lib/api';
import { dictionaries } from '../src/lib/i18n';
import { voiceErrorMessage } from '../src/features/voice/errors';

test('exhausted provider quota asks for account attention instead of a temporary retry', () => {
  for (const copy of Object.values(dictionaries)) {
    assert.equal(
      voiceErrorMessage(new ApiError('AI_QUOTA_EXCEEDED', 503), copy),
      copy.voiceQuotaExceeded,
    );
    assert.notEqual(copy.voiceQuotaExceeded, copy.voiceRateLimited);
  }
});

test('voice errors distinguish a provider limit, missing speech, session loss and a disconnected book', () => {
  for (const copy of Object.values(dictionaries)) {
    assert.equal(
      voiceErrorMessage(new ApiError('AI_RATE_LIMITED', 429), copy),
      copy.voiceRateLimited,
    );
    assert.equal(voiceErrorMessage(new ApiError('RATE_LIMITED', 429), copy), copy.voiceRateLimited);
    assert.equal(
      voiceErrorMessage(new ApiError('TRANSCRIPTION_EMPTY', 422), copy),
      copy.voiceNoSpeech,
    );
    assert.equal(voiceErrorMessage(new ApiError('AUDIO_EMPTY', 400), copy), copy.voiceNoAudio);
    assert.equal(
      voiceErrorMessage(new ApiError('AUDIO_TOO_LARGE', 413), copy),
      copy.voiceAudioTooLarge,
    );
    assert.equal(voiceErrorMessage(new ApiError('UNAUTHORIZED', 401), copy), copy.sessionExpired);
    assert.equal(
      voiceErrorMessage(new ApiError('DB_NOT_CONFIGURED', 503), copy),
      copy.voiceLedgerUnavailable,
    );
    assert.equal(
      voiceErrorMessage(new ApiError('AI_NOT_CONFIGURED', 503), copy),
      copy.voiceProviderMissing,
    );
    assert.equal(
      voiceErrorMessage(new TypeError('untrusted provider text'), copy),
      copy.voiceProviderError,
    );
  }
});
