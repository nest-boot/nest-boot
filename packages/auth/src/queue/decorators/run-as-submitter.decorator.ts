import type { BaseJob } from "@nest-boot/queue";
import { Inject, type Type } from "@nestjs/common";

import { JobAuthService } from "../services/job-auth.service.js";

/**
 * Runs a workspace job with the submitter's current authorization on each attempt.
 * @returns A job class decorator that requires the AuthModule provider.
 */
export function RunAsSubmitter() {
  return (target: Type<BaseJob>): void => {
    Inject(JobAuthService)(target.prototype, "authorization");
  };
}
