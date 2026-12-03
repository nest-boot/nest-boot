/**
 * Executes `fn` with an `AbortSignal` and rejects when `timeoutMs` elapses first.
 * @param timeoutMs - Optional timeout in milliseconds.
 * @param fn - Callback receiving an `AbortSignal` aborted on timeout or completion.
 * @returns Resolved callback result.
 */
export async function runWithTimeout<T>(
  timeoutMs: number | undefined,
  fn: (signal: AbortSignal) => T | PromiseLike<T>,
): Promise<T> {
  const controller = new AbortController();
  const { signal } = controller;
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  try {
    const execution = Promise.resolve().then(() => fn(signal));
    if (timeoutMs === undefined) {
      return await execution;
    }

    const abortPromise = new Promise<never>((_, reject) => {
      onAbort = () => {
        reject(
          signal.reason instanceof Error
            ? signal.reason
            : new Error(`timeout of ${timeoutMs}ms exceeded`),
        );
      };
      signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort(new Error(`timeout of ${timeoutMs}ms exceeded`));
      }, timeoutMs);
    });

    return await Promise.race([execution, abortPromise]);
  } catch (error) {
    if (timedOut && timeoutMs !== undefined) {
      throw new Error(`timeout of ${timeoutMs}ms exceeded`, { cause: error });
    }
    throw error;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    if (onAbort) {
      signal.removeEventListener("abort", onAbort);
    }
    controller.abort();
  }
}
