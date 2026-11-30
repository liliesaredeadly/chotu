import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VoiceCapture, MAX_AUDIO_BYTES } from '../src/features/voice/capture';
import type {
  CaptureRecorder,
  CaptureState,
  CaptureError,
  CaptureStream,
} from '../src/features/voice/capture';

function fixture(requestStream?: () => Promise<CaptureStream>) {
  let stopped = 0;
  let started = 0;
  let timer: (() => void) | undefined;
  const states: CaptureState[] = [];
  const errors: CaptureError[] = [];
  const audio: Blob[] = [];
  const stream = {
    getTracks: () => [
      {
        stop: () => {
          stopped++;
        },
      },
    ],
  };
  const recorder: CaptureRecorder = {
    state: 'inactive',
    mimeType: 'audio/webm',
    ondataavailable: null,
    onstop: null,
    onerror: null,
    start() {
      started++;
      this.state = 'recording';
    },
    stop() {
      this.state = 'inactive';
      this.onstop?.();
    },
  };
  const capture = new VoiceCapture(
    {
      requestStream: requestStream || (async () => stream),
      createRecorder: () => recorder,
      setTimer: (callback) => {
        timer = callback;
        return 1;
      },
      clearTimer: () => {
        timer = undefined;
      },
    },
    {
      onState: (state) => states.push(state),
      onAudio: (blob) => audio.push(blob),
      onError: (error) => errors.push(error),
    },
  );
  return {
    capture,
    recorder,
    stream,
    states,
    errors,
    audio,
    get stopped() {
      return stopped;
    },
    get started() {
      return started;
    },
    timeout() {
      timer?.();
    },
  };
}

test('capture emits only recorded audio and stops tracks at its duration bound', async () => {
  const item = fixture();
  await item.capture.start();
  assert.equal(item.started, 1);
  item.recorder.ondataavailable?.({ data: new Blob(['spoken command']) });
  item.timeout();
  assert.equal(item.stopped, 1);
  assert.equal(item.audio.length, 1);
  assert.equal(item.states.at(-1), 'idle');
});
test('cancel during permission prompt stops late tracks without recording or uploading', async () => {
  let grant!: (stream: CaptureStream) => void;
  const item = fixture(
    () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  );
  const pending = item.capture.start();
  item.capture.cancel();
  grant(item.stream);
  await pending;
  assert.equal(item.stopped, 1);
  assert.equal(item.started, 0);
  assert.equal(item.audio.length, 0);
});
test('permission failure and oversized audio recover to manual input without upload', async () => {
  const denied = fixture(async () => {
    throw new DOMException('No', 'NotAllowedError');
  });
  await denied.capture.start();
  assert.deepEqual(denied.errors, ['permission_denied']);
  const large = fixture();
  await large.capture.start();
  large.recorder.ondataavailable?.({ data: new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)]) });
  assert.deepEqual(large.errors, ['audio_too_large']);
  assert.equal(large.audio.length, 0);
  assert.equal(large.stopped, 1);
});

test('a missing microphone is distinguished from denied permission and returns to idle', async () => {
  const missing = fixture(async () => {
    throw new DOMException('No recording device', 'NotFoundError');
  });
  await missing.capture.start();
  assert.deepEqual(missing.errors, ['microphone_missing']);
  assert.equal(missing.states.at(-1), 'idle');
  assert.equal(missing.started, 0);
  assert.equal(missing.audio.length, 0);
});

test('an unavailable microphone is distinguished from denied permission and returns to idle', async () => {
  const unavailable = fixture(async () => {
    throw new DOMException('Device could not be opened', 'NotReadableError');
  });
  await unavailable.capture.start();
  assert.deepEqual(unavailable.errors, ['microphone_unavailable']);
  assert.equal(unavailable.states.at(-1), 'idle');
  assert.equal(unavailable.started, 0);
  assert.equal(unavailable.audio.length, 0);
});
test('cancel after recording discards chunks and an empty recording is never uploaded', async () => {
  const cancelled = fixture();
  await cancelled.capture.start();
  cancelled.recorder.ondataavailable?.({ data: new Blob(['draft audio']) });
  cancelled.capture.cancel();
  assert.equal(cancelled.audio.length, 0);
  assert.equal(cancelled.stopped, 1);
  const empty = fixture();
  await empty.capture.start();
  empty.capture.stop();
  assert.deepEqual(empty.errors, ['no_audio']);
});

test('cancelling from a recording state listener does not install a timer after cleanup', async () => {
  let timers = 0;
  let stopped = 0;
  const recorder: CaptureRecorder = {
    state: 'inactive',
    mimeType: 'audio/webm',
    ondataavailable: null,
    onstop: null,
    onerror: null,
    start() {
      this.state = 'recording';
    },
    stop() {
      this.state = 'inactive';
      this.onstop?.();
    },
  };
  const capture = new VoiceCapture(
    {
      requestStream: async () => ({
        getTracks: () => [
          {
            stop: () => {
              stopped++;
            },
          },
        ],
      }),
      createRecorder: () => recorder,
      setTimer: () => {
        timers++;
        return timers;
      },
      clearTimer: () => {
        timers--;
      },
    },
    {
      onState: (state) => {
        if (state === 'recording') capture.cancel();
      },
      onAudio: () => assert.fail('Cancelled capture must not emit audio'),
      onError: () => assert.fail('Cancellation is not a recording error'),
    },
  );

  await capture.start();
  assert.equal(stopped, 1);
  assert.equal(timers, 0);
});
