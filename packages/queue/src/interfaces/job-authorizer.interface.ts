import type { RequestContext } from "@nest-boot/request-context";

import type { JobAuth } from "../types/job-auth.type.js";

/** Application service that checks the local policy and stages worker identity. */
export interface JobAuthorizer<P> {
  capture(permissions: readonly P[]): JobAuth;
  restore(
    auth: JobAuth,
    permissions: readonly P[],
    context: RequestContext,
  ): void;
}
