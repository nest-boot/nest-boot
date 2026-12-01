import { BadRequestException } from "@nestjs/common";

/**
 * Maps an aborted signal into the appropriate `BadRequestException`.
 * @param signal - Aborted signal.
 * @param timeoutError - Deadline timeout exception.
 * @param fallbackMessage - Message used for caller-initiated aborts.
 * @returns Normalized `BadRequestException`.
 */
export function abortException(
  signal: AbortSignal,
  timeoutError: BadRequestException,
  fallbackMessage = "Failed to fetch external file URL",
): BadRequestException {
  if (signal.reason === timeoutError) {
    return timeoutError;
  }
  return signal.reason instanceof BadRequestException
    ? signal.reason
    : new BadRequestException(fallbackMessage);
}
