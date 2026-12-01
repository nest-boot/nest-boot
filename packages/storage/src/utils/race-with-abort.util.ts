import { BadRequestException } from "@nestjs/common";

import { abortException } from "./abort-exception.util.js";

/**
 * Races an async DNS operation against the fetch deadline / abort signal.
 * @param promise - Pending operation.
 * @param signal - Effective abort signal.
 * @param timeoutError - Deadline timeout exception.
 * @returns Resolved operation value.
 */
export async function raceWithAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  timeoutError: BadRequestException,
): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => undefined);
    throw abortException(signal, timeoutError);
  }

  return await new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      promise.catch(() => undefined);
      reject(abortException(signal, timeoutError));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
