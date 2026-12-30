import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import type { JobAuthorizer } from "../interfaces/job-authorizer.interface.js";
import { BaseJob } from "./base.job.js";

/**
 * Requires a fresh authorization for each submission and verifies it before execution.
 * @template P - A permission understood by the application's authorizer.
 */
export abstract class BaseAuthJob<P> extends BaseJob {
  protected abstract readonly jobAuthService: JobAuthorizer<P>;

  /**
   * @param data - Business input after JSON serialization.
   * @returns Local policy shared by the producer and worker.
   */
  abstract permissions(data: Record<string, unknown>): readonly P[];

  override readonly authorization: JobAuthorization = {
    capture: (data) => this.jobAuthService.capture(this.permissions(data)),
    restore: (data, auth, context) => {
      this.jobAuthService.restore(auth, this.permissions(data), context);
    },
  };
}
