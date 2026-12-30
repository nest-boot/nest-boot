import type { JobAuth } from "../types/job-auth.type.js";

/** Captures a submitter and restores the live identity on every attempt. */
export interface JobAuthorization {
  capture(): JobAuth;
  /** Sets the initial database scope before the worker's manager is created. */
  prepareSession?(): void;
  restore(auth: JobAuth): Promise<void>;
}
