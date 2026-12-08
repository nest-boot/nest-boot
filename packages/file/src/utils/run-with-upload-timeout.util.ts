import { BadRequestException } from "@nestjs/common";

import { linkedAbortController } from "./linked-abort-controller.util.js";
import { raceWithAbortSignal } from "./race-with-abort-signal.util.js";

/**
 * Executes an async storage operation under a linked timeout and optional external abort signal.
 * @param defaultTimeoutMs - Default timeout in milliseconds used when `timeoutOverride` is omitted.
 * @param signal - Optional caller abort signal.
 * @param timeoutOverride - Optional positive integer timeout override in milliseconds.
 * @param operation - Async operation receiving the linked abort signal and effective timeout.
 * @returns Result of the async operation.
 */
export async function runWithUploadTimeout<T>(
  defaultTimeoutMs: number,
  signal: AbortSignal | undefined,
  timeoutOverride: number | undefined,
  operation: (abortSignal: AbortSignal, timeoutMs: number) => Promise<T>,
): Promise<T> {
  let timeoutMs: number;
  if (timeoutOverride === undefined) {
    timeoutMs = defaultTimeoutMs;
  } else {
    if (!Number.isSafeInteger(timeoutOverride) || timeoutOverride < 1) {
      throw new BadRequestException(
        "Storage upload timeout must be a positive integer",
      );
    }
    timeoutMs = timeoutOverride;
  }

  const timeoutError = new Error(
    `Storage upload timed out after ${String(timeoutMs)}ms`,
  );
  const { controller, dispose } = linkedAbortController(
    signal,
    timeoutMs,
    timeoutError,
  );

  try {
    return await raceWithAbortSignal(
      operation(controller.signal, timeoutMs),
      controller.signal,
    );
  } catch (error) {
    if (
      controller.signal.reason === timeoutError &&
      !(error instanceof BadRequestException)
    ) {
      throw timeoutError;
    }
    throw error;
  } finally {
    dispose();
  }
}
