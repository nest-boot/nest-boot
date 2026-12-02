import type { HttpException } from "@nestjs/common";

import { abortException } from "./abort-exception.util.js";

/**
 * Throws the corresponding HTTP exception if `signal` has already aborted.
 * @param signal - Effective abort signal.
 * @param timeoutError - Deadline timeout exception.
 */
export function throwIfSignalAborted(
  signal: AbortSignal,
  timeoutError: HttpException,
): void {
  if (signal.aborted) {
    throw abortException(signal, timeoutError);
  }
}
