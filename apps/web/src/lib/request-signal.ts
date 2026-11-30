/** Combines caller cancellation and a deadline without requiring AbortSignal.any on older Chrome. */
export function requestSignal(external?: AbortSignal | null, milliseconds = 15_000) {
  const controller = new AbortController();
  const abort = () => controller.abort(external?.reason);
  const timer = setTimeout(
    () => controller.abort(new DOMException('Timed out', 'TimeoutError')),
    milliseconds,
  );
  if (external?.aborted) abort();
  else external?.addEventListener('abort', abort, { once: true });
  return {
    signal: controller.signal,
    dispose() {
      clearTimeout(timer);
      external?.removeEventListener('abort', abort);
    },
  };
}
