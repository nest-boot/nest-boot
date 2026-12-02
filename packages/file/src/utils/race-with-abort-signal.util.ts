import { asError } from "./as-error.util.js";

/**
 * Races an async operation against an `AbortSignal`.
 * @param promise - Operation to await.
 * @param signal - Abort signal to observe.
 * @returns Resolved value of `promise`.
 */
export async function raceWithAbortSignal<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => undefined);
    throw asError(signal.reason ?? new Error("Upload aborted."));
  }
  return await new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      promise.catch(() => undefined);
      reject(asError(signal.reason ?? new Error("Upload aborted.")));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(asError(error));
      },
    );
  });
}
