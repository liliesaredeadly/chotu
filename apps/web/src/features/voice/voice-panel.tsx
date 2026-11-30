'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type {
  AssistantStatus,
  AssistantUnderstanding,
  CreateEntry,
  Customer,
  VoiceLanguage,
} from '@chotu/contracts';
import { Button, Select } from '@/components/ui';
import { ChotuMascot } from '@/components/chotu-mascot';
import { Icon } from '@/components/icon';
import { api } from '@/lib/api';
import type { Copy, Locale } from '@/lib/i18n';
import { browserVoiceCapture } from './capture';
import type { CaptureError, CaptureState, VoiceCapture } from './capture';
import { VoiceDraftEditor } from './draft-editor';
import { transcribeAudio } from './upload';
import { voiceErrorMessage } from './errors';
import './voice-panel.css';

interface VoicePanelProps {
  token: string;
  copy: Copy;
  locale: Locale;
  online: boolean;
  canWrite: boolean;
  onDraft: (draft: CreateEntry, customer: Customer) => void;
}
const languages: { value: VoiceLanguage; label: string }[] = [
  { value: 'hi', label: 'हिन्दी' },
  { value: 'bn', label: 'বাংলা' },
  { value: 'en', label: 'English' },
  { value: 'hinglish', label: 'Hinglish' },
];

export function VoicePanel({ token, copy, locale, online, canWrite, onDraft }: VoicePanelProps) {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const active = useRef(true);
  const capture = useRef<VoiceCapture | null>(null);
  const upload = useRef<AbortController | null>(null);
  const understanding = useRef<AbortController | null>(null);
  const [language, setLanguage] = useState<VoiceLanguage>(locale === 'hi' ? 'hi' : 'en');
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [reload, setReload] = useState(0);
  const [captureState, setCaptureState] = useState<CaptureState>('idle');
  const [phase, setPhase] = useState<'idle' | 'transcribing' | 'understanding'>('idle');
  const [transcript, setTranscript] = useState('');
  const [transcriptError, setTranscriptError] = useState(false);
  const [result, setResult] = useState<AssistantUnderstanding | null>(null);
  const [resultRevision, setResultRevision] = useState(0);
  const [error, setError] = useState('');
  const [lastAudio, setLastAudio] = useState<Blob | null>(null);
  const capturing = captureState !== 'idle';

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      capture.current?.cancel();
      upload.current?.abort();
      understanding.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!online) {
      capture.current?.cancel();
      upload.current?.abort();
      understanding.current?.abort();
    }
  }, [online]);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const next = await api<AssistantStatus>('/v1/assistant/status', token, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setStatus(next);
          setStatusError('');
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setStatus(null);
          setStatusError(voiceErrorMessage(failure, copy));
        }
      }
    }
    if (online) void check();
    return () => controller.abort();
  }, [token, online, reload, copy]);

  function cancel() {
    capture.current?.cancel();
    upload.current?.abort();
    understanding.current?.abort();
    upload.current = null;
    understanding.current = null;
    setPhase('idle');
    setLastAudio(null);
  }
  function captureError(reason: CaptureError) {
    if (!active.current) return;
    setError(
      reason === 'permission_denied'
        ? copy.voiceDenied
        : reason === 'microphone_missing'
          ? copy.voiceMicrophoneMissing
          : reason === 'microphone_unavailable'
            ? copy.voiceMicrophoneUnavailable
            : reason === 'no_audio'
              ? copy.voiceNoAudio
              : reason === 'audio_too_large'
                ? copy.voiceAudioTooLarge
                : copy.voiceCaptureFailed,
    );
  }
  async function transcribe(audio: Blob) {
    upload.current?.abort();
    understanding.current?.abort();
    const controller = new AbortController();
    upload.current = controller;
    setPhase('transcribing');
    setError('');
    setResult(null);
    setLastAudio(audio);
    try {
      const response = await transcribeAudio(audio, token, language, controller.signal);
      if (active.current && !controller.signal.aborted) {
        setTranscript(response.text);
        setTranscriptError(false);
        setLastAudio(null);
        input.current?.focus();
      }
    } catch (failure) {
      if (active.current && !controller.signal.aborted) setError(voiceErrorMessage(failure, copy));
    } finally {
      if (active.current && upload.current === controller) setPhase('idle');
    }
  }
  function record() {
    if (!online || !status?.transcription || capturing || phase !== 'idle') return;
    setError('');
    setLastAudio(null);
    setResult(null);
    capture.current?.cancel();
    capture.current = browserVoiceCapture({
      onState: (state) => {
        if (active.current) setCaptureState(state);
      },
      onAudio: (audio) => {
        if (active.current) void transcribe(audio);
      },
      onError: captureError,
    });
    if (capture.current) void capture.current.start();
    else setError(copy.voiceUnsupported);
  }
  async function understand() {
    if (!transcript.trim()) {
      setTranscriptError(true);
      input.current?.focus();
      return;
    }
    if (
      !online ||
      !canWrite ||
      !status?.understanding ||
      capturing ||
      phase !== 'idle' ||
      (understanding.current && !understanding.current.signal.aborted)
    )
      return;
    const controller = new AbortController();
    understanding.current?.abort();
    understanding.current = controller;
    setPhase('understanding');
    setError('');
    setResult(null);
    setLastAudio(null);
    try {
      const next = await api<AssistantUnderstanding>('/v1/assistant/understand', token, {
        method: 'POST',
        body: { transcript: transcript.trim(), language },
        signal: controller.signal,
        timeoutMs: 40_000,
      });
      if (active.current && !controller.signal.aborted) {
        setResult(next);
        setResultRevision((value) => value + 1);
      }
    } catch (failure) {
      if (active.current && !controller.signal.aborted) setError(voiceErrorMessage(failure, copy));
    } finally {
      if (active.current && understanding.current === controller) {
        understanding.current = null;
        setPhase('idle');
      }
    }
  }
  function issueText(issue: AssistantUnderstanding['issues'][number]) {
    if (issue === 'multiple_transactions') return copy.voiceMultiple;
    if (issue === 'low_confidence') return copy.voiceLowConfidence;
    if (issue === 'amount_missing' || issue === 'amount_invalid') return copy.voiceAmountIssue;
    if (issue === 'type_unclear') return copy.voiceTypeIssue;
    if (issue === 'date_invalid') return copy.voiceDateIssue;
    return copy.voiceCustomerIssue;
  }
  return (
    <section
      className="surface voice-panel"
      aria-labelledby={`${id}-title`}
      data-state={phase !== 'idle' ? phase : captureState}
    >
      <div className="voice-header">
        <span className="voice-assistant-name">
          <span className="voice-brand-spark" aria-hidden="true">
            ✦
          </span>
          {copy.assistantName}
        </span>
        <div className="voice-conversation">
          <ChotuMascot size="medium" animated className="voice-chotu" />
          <div className="voice-message">
            <h2 id={`${id}-title`}>{copy.voicePrompt}</h2>
            <p>{copy.voiceIntro}</p>
          </div>
        </div>
      </div>
      <div className="voice-capture">
        <button
          className="microphone-button"
          type="button"
          aria-label={captureState === 'recording' ? copy.voiceStop : copy.voiceStart}
          aria-pressed={captureState === 'recording'}
          aria-describedby={`${id}-capture-status`}
          disabled={
            (captureState !== 'recording' && (!online || !status?.transcription)) ||
            captureState === 'requesting' ||
            captureState === 'stopping' ||
            phase !== 'idle'
          }
          onClick={() => (captureState === 'recording' ? capture.current?.stop() : record())}
        >
          <span className="voice-mic-circle">
            <svg
              className="microphone-icon"
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <rect x="9" y="2" width="6" height="13" rx="3" />
              <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
            </svg>
          </span>
          <span className="voice-mic-label">
            {captureState === 'recording' ? copy.voiceStop : copy.voiceStart}
          </span>
        </button>
        <p className="voice-capture-status" id={`${id}-capture-status`} role="status">
          {captureState === 'requesting'
            ? copy.voiceWaitingPermission
            : captureState === 'recording'
              ? copy.voiceRecording
              : phase === 'transcribing'
                ? copy.voiceTranscribing
                : phase === 'understanding'
                  ? copy.voiceProcessing
                  : captureState === 'stopping'
                    ? copy.voiceStopping
                    : !online
                      ? copy.offline
                      : !status && !statusError
                        ? copy.voiceChecking
                        : copy.voiceCaptureLimit}
        </p>
        {(capturing || phase !== 'idle') && (
          <Button variant="secondary" onClick={cancel}>
            {capturing ? copy.voiceCancel : copy.cancel}
          </Button>
        )}
        <div className="voice-language">
          <Select
            label={copy.voiceLanguage}
            value={language}
            onChange={(event) => {
              cancel();
              setLanguage(event.target.value as VoiceLanguage);
              setResult(null);
              setError('');
            }}
            disabled={capturing || phase !== 'idle'}
          >
            {languages.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {status && (!status.transcription || (canWrite && !status.understanding)) && (
        <p className="inline-status">{copy.voiceProviderMissing}</p>
      )}
      {!canWrite && <p className="inline-status">{copy.voiceLedgerUnavailable}</p>}
      {statusError && (
        <div className="form-error" role="alert">
          <p>{statusError}</p>
          <Button
            variant="secondary"
            onClick={() => setReload((value) => value + 1)}
            disabled={!online}
          >
            {copy.retry}
          </Button>
        </div>
      )}
      {error && (
        <div className="form-error" role="alert">
          <p>{error}</p>
          {lastAudio && phase === 'idle' && (
            <Button
              variant="secondary"
              onClick={() => void transcribe(lastAudio)}
              disabled={!online || !status?.transcription}
            >
              {copy.retry}
            </Button>
          )}
        </div>
      )}
      <div className="voice-text-alternative">
        <span>{copy.voiceManual}</span>
      </div>
      <div className="field voice-transcript">
        <label htmlFor={`${id}-transcript`}>{copy.voiceTranscript}</label>
        <textarea
          className="resize-none"
          ref={input}
          id={`${id}-transcript`}
          rows={2}
          maxLength={2000}
          value={transcript}
          placeholder={copy.voiceTypePlaceholder}
          disabled={capturing || phase === 'transcribing'}
          onChange={(event) => {
            understanding.current?.abort();
            setPhase('idle');
            setTranscript(event.target.value);
            setResult(null);
            setTranscriptError(false);
            setError('');
            setLastAudio(null);
          }}
          aria-invalid={transcriptError}
          aria-describedby={transcriptError ? `${id}-transcript-error` : `${id}-transcript-hint`}
        />
        {transcriptError ? (
          <p className="field-error" id={`${id}-transcript-error`}>
            {copy.voiceTranscriptRequired}
          </p>
        ) : (
          <p className="field-hint" id={`${id}-transcript-hint`}>
            {copy.voiceTranscriptHint}
          </p>
        )}
      </div>
      <div className="voice-actions">
        <Button
          onClick={() => void understand()}
          busy={phase === 'understanding'}
          disabled={
            !online || !canWrite || !status?.understanding || capturing || phase === 'transcribing'
          }
        >
          {phase === 'understanding' ? copy.voiceProcessing : copy.voiceUnderstand}
          <Icon name="chevron" size={18} />
        </Button>
      </div>
      {result && (
        <div className="voice-extraction">
          <h3 className="voice-extraction-title">
            {result.status === 'ready' ? copy.voiceReview : copy.voiceClarify}
          </h3>
          <div className="voice-metadata">
            <span>
              {copy.voiceRecognizedLanguage}:{' '}
              {languages.find((item) => item.value === result.extraction.language)?.label || '—'}
            </span>
            <span>
              {copy.voiceConfidence}: {Math.round(result.extraction.confidence * 100)}% ·{' '}
              {copy.voiceModelEstimate}
            </span>
          </div>
          {result.issues.length > 0 && (
            <ul className="voice-issues">
              {[...new Set(result.issues.map(issueText))].map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
          <VoiceDraftEditor
            key={resultRevision}
            result={result}
            token={token}
            copy={copy}
            locale={locale}
            online={online}
            canWrite={canWrite}
            onDraft={onDraft}
          />
        </div>
      )}
    </section>
  );
}
