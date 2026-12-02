import { BadRequestException } from "@nestjs/common";

import { abortException } from "./abort-exception.util.js";

/**
 * Throws a normalized `BadRequestException` if `signal` has already aborted.
 * @param signal - Effective abort signal.
 * @param timeoutError - Deadline timeout exception.
 */
export function throwIfSignalAborted(
  signal: AbortSignal,
  timeoutError: BadRequestException,
): void {
  if (signal.aborted) {
    throw abortException(signal, timeoutError);
  }
}
