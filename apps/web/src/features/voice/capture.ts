export type CaptureState = 'idle' | 'requesting' | 'recording' | 'stopping';
export type CaptureError =
  | 'permission_denied'
  | 'microphone_missing'
  | 'microphone_unavailable'
  | 'capture_failed'
  | 'no_audio'
  | 'audio_too_large';
export interface CaptureStream {
  getTracks(): { stop(): void }[];
}
export interface CaptureRecorder {
  state: string;
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: (() => void) | null;
  start(timeslice?: number): void;
  stop(): void;
}
export interface CaptureListeners {
  onState(state: CaptureState): void;
  onAudio(audio: Blob): void;
  onError(error: CaptureError): void;
}
export interface CaptureDependencies {
  requestStream(): Promise<CaptureStream>;
  createRecorder(stream: CaptureStream): CaptureRecorder;
  setTimer(callback: () => void, milliseconds: number): unknown;
  clearTimer(timer: unknown): void;
}
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
export class VoiceCapture {
  private generation = 0;
  private state: CaptureState = 'idle';
  private stream?: CaptureStream;
  private recorder?: CaptureRecorder;
  private timer?: unknown;
  private chunks: Blob[] = [];
  private bytes = 0;
  constructor(
    private dependencies: CaptureDependencies,
    private listeners: CaptureListeners,
  ) {}
  private change(state: CaptureState) {
    this.state = state;
    this.listeners.onState(state);
  }
  private release() {
    if (this.timer !== undefined) this.dependencies.clearTimer(this.timer);
    this.timer = undefined;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
  }
  async start(): Promise<void> {
    if (this.state !== 'idle') return;
    const generation = ++this.generation;
    this.chunks = [];
    this.bytes = 0;
    this.change('requesting');
    try {
      const stream = await this.dependencies.requestStream();
      if (generation !== this.generation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const recorder = this.dependencies.createRecorder(stream);
      this.recorder = recorder;
      recorder.ondataavailable = (event) => {
        if (generation !== this.generation || !event.data.size) return;
        this.bytes += event.data.size;
        if (this.bytes > MAX_AUDIO_BYTES) {
          this.cancel();
          this.listeners.onError('audio_too_large');
          return;
        }
        this.chunks.push(event.data);
      };
      recorder.onerror = () => {
        if (generation === this.generation) {
          this.cancel();
          this.listeners.onError('capture_failed');
        }
      };
      recorder.onstop = () => {
        if (generation !== this.generation) return;
        this.release();
        this.recorder = undefined;
        const audio = new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' });
        this.chunks = [];
        this.bytes = 0;
        ++this.generation;
        this.change('idle');
        if (audio.size) this.listeners.onAudio(audio);
        else this.listeners.onError('no_audio');
      };
      recorder.start(250);
      this.change('recording');
      if (generation !== this.generation) return;
      this.timer = this.dependencies.setTimer(() => this.stop(), 30_000);
    } catch (error) {
      if (generation !== this.generation) return;
      this.cancel();
      const name = error && typeof error === 'object' && 'name' in error ? error.name : '';
      this.listeners.onError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'permission_denied'
          : name === 'NotFoundError'
            ? 'microphone_missing'
            : name === 'NotReadableError'
              ? 'microphone_unavailable'
              : 'capture_failed',
      );
    }
  }
  stop(): void {
    if (!this.recorder || this.state !== 'recording') return;
    this.change('stopping');
    try {
      this.recorder.stop();
    } catch {
      this.cancel();
      this.listeners.onError('capture_failed');
    } finally {
      this.release();
    }
  }
  cancel(): void {
    ++this.generation;
    const recorder = this.recorder;
    this.recorder = undefined;
    this.chunks = [];
    this.bytes = 0;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* Tracks still stop below. */
      }
    }
    this.release();
    this.change('idle');
  }
}

/** Called only after the shopkeeper presses Record; no permission prompt occurs on page load. */
export function browserVoiceCapture(listeners: CaptureListeners): VoiceCapture | null {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  return new VoiceCapture(
    {
      requestStream: () =>
        navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        }),
      createRecorder: (stream) => {
        const mimeType = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
        ].find((type) => MediaRecorder.isTypeSupported(type));
        return new MediaRecorder(stream as MediaStream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: 24_000,
        }) as unknown as CaptureRecorder;
      },
      setTimer: (callback, milliseconds) => setTimeout(callback, milliseconds),
      clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
    },
    listeners,
  );
}
