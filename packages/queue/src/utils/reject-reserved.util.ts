import { JOB_CONTEXT_KEY as KEY } from "../queue.constants.js";

/**
 * @param data - User-supplied job input.
 * @internal
 */
export function rejectReserved(data: unknown): void {
  if (data && typeof data === "object" && Object.hasOwn(data, KEY)) {
    throw new TypeError("Reserved job field: __REQUEST_CONTEXT__");
  }
}
