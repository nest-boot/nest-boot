import { RequestContext } from "@nest-boot/request-context";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import { jobHeadersSchema } from "../schemas/job-headers.schema.js";
import type { JobHeaders } from "../types/job-headers.type.js";

/**
 * Captures the submitting request before any asynchronous validation.
 * @param authorization - Opt-in authorization provider.
 * @returns A detached snapshot shared by one submission.
 * @internal
 */
export function captureJobHeaders(
  authorization?: JobAuthorization,
): JobHeaders {
  return jobHeadersSchema.parse({
    language: RequestContext.getLanguage(),
    timezone: RequestContext.getTimezone(),
    auth: authorization?.capture(),
  });
}
