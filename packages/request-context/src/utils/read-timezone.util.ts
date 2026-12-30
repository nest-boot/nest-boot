import type { HttpRequestLike } from "../interfaces/http-request-like.interface.js";
import { formatTimezoneOffset } from "./format-timezone-offset.util.js";
import { resolveTimezone } from "./resolve-timezone.util.js";

/**
 * @param headers - Incoming request headers.
 * @returns The named timezone, or a fixed offset for older clients.
 */
export function readTimezone(
  headers?: HttpRequestLike["headers"],
): string | undefined {
  const zone = headers?.["x-timezone"];
  if (zone !== undefined) {
    return resolveTimezone(
      typeof zone === "string" && !/^[+-]/.test(zone) ? zone : undefined,
    );
  }
  const value = headers?.["x-timezone-offset"];
  if (
    typeof value === "string" &&
    /^-?\d{1,3}$/.test(value) &&
    Math.abs(Number(value)) <= 840
  ) {
    return formatTimezoneOffset(Number(value));
  }
  return undefined;
}
