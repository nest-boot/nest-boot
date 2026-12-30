import { RequestContext } from "@nest-boot/request-context";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import { JOB_CONTEXT_KEY as KEY } from "../queue.constants.js";
import { jobContextSchema as schema } from "../schemas/job-context.schema.js";

/**
 * @param data - Business input.
 * @param authorization - Opt-in authorization provider.
 * @returns Private transport payload.
 * @internal
 */
export function encodeJob(
  data: Record<string, unknown>,
  authorization?: JobAuthorization,
) {
  const context = schema.parse({
    language: RequestContext.getLanguage(),
    timezone: RequestContext.getTimezone(),
    auth: authorization?.capture(data),
  });
  return { ...data, [KEY]: context };
}
