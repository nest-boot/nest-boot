/**
 * Creates an `AbortController` linked to an optional upstream `AbortSignal` and optional timeout.
 * @param signal - Upstream abort signal to forward.
 * @param timeoutMs - Optional timeout duration in milliseconds before aborting.
 * @param timeoutReason - Reason passed to `controller.abort()` when the timeout fires.
 * @returns Linked controller and a listener/timer cleanup callback.
 */
export function linkedAbortController(
  signal?: AbortSignal,
  timeoutMs?: number,
  timeoutReason?: unknown,
): {
  controller: AbortController;
  dispose: () => void;
} {
  const controller = new AbortController();
  const abort = () => {
    controller.abort(signal?.reason);
  };

  if (signal?.aborted) {
    abort();
  } else {
    signal?.addEventListener("abort", abort, { once: true });
  }

  const timer =
    timeoutMs !== undefined && !controller.signal.aborted
      ? setTimeout(() => {
          controller.abort(timeoutReason);
        }, timeoutMs)
      : undefined;
  timer?.unref();

  return {
    controller,
    dispose: () => {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      signal?.removeEventListener("abort", abort);
    },
  };
}
