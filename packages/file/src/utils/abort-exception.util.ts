import { BadRequestException, type HttpException } from "@nestjs/common";

/**
 * Maps an aborted signal into the appropriate HTTP exception.
 * @param signal - Aborted signal.
 * @param timeoutError - Deadline timeout exception.
 * @param fallbackMessage - Message used for caller-initiated aborts.
 * @returns Normalized HTTP exception.
 */
export function abortException(
  signal: AbortSignal,
  timeoutError: HttpException,
  fallbackMessage = "Failed to fetch external file URL",
): HttpException {
  if (signal.reason === timeoutError) {
    return timeoutError;
  }
  return signal.reason instanceof BadRequestException
    ? signal.reason
    : new BadRequestException(fallbackMessage);
}
