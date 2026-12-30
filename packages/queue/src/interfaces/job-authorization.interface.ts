import type { RequestContext } from "@nest-boot/request-context";

import type { JobAuth } from "../types/job-auth.type.js";

/** Authorization hooks on a protected job definition. */
export interface JobAuthorization {
  capture(data: Record<string, unknown>): JobAuth;
  restore(
    data: Record<string, unknown>,
    auth: JobAuth,
    context: RequestContext,
  ): void;
}
