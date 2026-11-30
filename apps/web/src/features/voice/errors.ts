import { ApiError } from '@/lib/api';
import type { Copy } from '@/lib/i18n';

export function voiceErrorMessage(failure: unknown, copy: Copy): string {
  if (!(failure instanceof ApiError)) return copy.voiceProviderError;
  if (failure.code === 'AI_QUOTA_EXCEEDED') return copy.voiceQuotaExceeded;
  if (failure.status === 401 || failure.status === 403) return copy.sessionExpired;
  if (failure.status === 429) return copy.voiceRateLimited;
  if (failure.status === 413 || failure.code === 'AUDIO_TOO_LARGE') return copy.voiceAudioTooLarge;
  if (failure.code === 'TRANSCRIPTION_EMPTY') return copy.voiceNoSpeech;
  if (failure.code === 'AUDIO_EMPTY' || failure.code === 'INVALID_AUDIO') return copy.voiceNoAudio;
  if (failure.code === 'DB_NOT_CONFIGURED') return copy.voiceLedgerUnavailable;
  if (failure.code === 'AI_NOT_CONFIGURED') return copy.voiceProviderMissing;
  return copy.voiceProviderError;
}
