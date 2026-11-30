import type { ApiErrorBody, TranscriptionResult, VoiceLanguage } from '@chotu/contracts';
import { ApiError } from '@/lib/api';
import { requestSignal } from '@/lib/request-signal';
import { MAX_AUDIO_BYTES } from './capture';

export async function transcribeAudio(
  audio: Blob,
  token: string,
  language: VoiceLanguage,
  signal?: AbortSignal,
): Promise<TranscriptionResult> {
  if (!audio.size) throw new ApiError('AUDIO_EMPTY', 400);
  if (audio.size > MAX_AUDIO_BYTES) throw new ApiError('AUDIO_TOO_LARGE', 413);
  const request = requestSignal(signal, 40_000);
  try {
    const response = await fetch(`/api/v1/assistant/transcribe?language=${language}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': audio.type || 'audio/webm' },
      body: audio,
      cache: 'no-store',
      signal: request.signal,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
      throw new ApiError(
        body?.error?.code || 'TRANSCRIPTION_UNAVAILABLE',
        response.status,
        body?.error?.requestId,
      );
    }
    const result = (await response.json()) as TranscriptionResult;
    if (typeof result.text !== 'string' || !result.text.trim() || result.text.length > 2000)
      throw new ApiError('TRANSCRIPTION_INVALID', 502);
    return result;
  } catch (error) {
    if (signal?.aborted || error instanceof ApiError) throw error;
    throw new ApiError('TRANSCRIPTION_UNAVAILABLE', 503);
  } finally {
    request.dispose();
  }
}
