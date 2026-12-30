import type { JobHeaders } from "../types/job-headers.type.js";

/** Captures a submitter and restores the live identity on every attempt. */
export interface JobAuthorization {
  /** Returns string headers in the `auth-` namespace. */
  capture(): JobHeaders;
  /** Sets the initial database scope before the worker's manager is created. */
  prepareSession?(): void;
  restore(auth: JobHeaders): Promise<void>;
}
