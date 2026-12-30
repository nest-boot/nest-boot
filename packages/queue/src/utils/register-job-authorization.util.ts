import type {
  RequestContext,
  RequestContextMiddlewareManager,
} from "@nest-boot/request-context";
import { UnauthorizedException } from "@nestjs/common";
import { UnrecoverableError } from "bullmq";

import type { JobAuthorizationAttempt } from "../interfaces/job-authorization-attempt.interface.js";

export const jobAuthorizations = new WeakMap<
  RequestContext,
  JobAuthorizationAttempt
>();

/**
 * @param manager - Application middleware registry.
 * @internal
 */
export function registerJobAuthorization(
  manager: RequestContextMiddlewareManager,
): void {
  manager.use(
    "queue-session",
    (ctx, next) => {
      const attempt = jobAuthorizations.get(ctx);
      if (attempt) {
        attempt.provider.prepareSession?.();
        attempt.state = "prepared";
      }
      return next();
    },
    { before: ["database", "auth-job"] },
  );

  manager.use(
    "auth-job",
    async (ctx, next) => {
      const attempt = jobAuthorizations.get(ctx);
      if (attempt?.state === "prepared") {
        try {
          await attempt.provider.restore(attempt.auth);
        } catch (error) {
          if (error instanceof UnauthorizedException) {
            throw new UnrecoverableError("Invalid job authorization");
          }
          throw error;
        }
        attempt.state = "restored";
      }
      return await next();
    },
    { after: ["database"] },
  );
}
