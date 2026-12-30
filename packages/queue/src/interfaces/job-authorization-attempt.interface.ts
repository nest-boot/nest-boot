import type { JobAuth } from "../types/job-auth.type.js";
import type { JobAuthorization } from "./job-authorization.interface.js";

/** State local to one execution, including retries of the same BullMQ job. */
export interface JobAuthorizationAttempt {
  provider: JobAuthorization;
  auth: JobAuth;
  state: "pending" | "prepared" | "restored";
}
