import type { JobHeaders } from "../types/job-headers.type.js";
import type { JobAuthorization } from "./job-authorization.interface.js";

/** State local to one execution, including retries of the same BullMQ job. */
export interface JobAuthorizationAttempt {
  provider: JobAuthorization;
  auth: JobHeaders;
  state: "pending" | "prepared" | "restored";
}
