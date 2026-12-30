import { RequestContext } from "@nest-boot/request-context";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import { jobHeadersSchema } from "../schemas/job-headers.schema.js";
import type { JobHeaders } from "../types/job-headers.type.js";

/**
 * Captures the submitting request before any asynchronous validation.
 * @param authorization - Opt-in authorization provider.
 * @returns A detached snapshot shared by one submission.
 * @throws {TypeError} When an authorization provider omits its identity headers.
 * @internal
 */
export function captureJobHeaders(
  authorization?: JobAuthorization,
): JobHeaders {
  const headers = jobHeadersSchema.parse({
    ...authorization?.capture(),
    language: RequestContext.getLanguage(),
    timezone: RequestContext.getTimezone(),
  });
  if (authorization && !authorization.select(headers)) {
    throw new TypeError("Missing identity headers for authorized job");
  }
  return headers;
}
