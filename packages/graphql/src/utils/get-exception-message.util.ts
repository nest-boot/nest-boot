import { isRecord } from "./is-record.util.js";

/**
 * Returns public exception message or the internal-error fallback.
 * @param response - HTTP response to inspect or update.
 * @returns Public exception message or the internal-error fallback.
 */
export function getExceptionMessage(response: unknown): string {
  if (typeof response === "string") {
    return response;
  }

  if (!isRecord(response)) {
    return "INTERNAL_SERVER_ERROR";
  }

  if (typeof response.message === "string") {
    return response.message;
  }

  if (
    Array.isArray(response.message) &&
    response.message.length > 0 &&
    response.message.every((message) => typeof message === "string")
  ) {
    return response.message.join(", ");
  }

  return typeof response.reason === "string"
    ? response.reason
    : "INTERNAL_SERVER_ERROR";
}
