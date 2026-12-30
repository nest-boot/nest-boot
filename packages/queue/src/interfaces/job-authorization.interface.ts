import type { JobHeaders } from "../types/job-headers.type.js";

/** Captures a submitter and restores the live identity on every attempt. */
export interface JobAuthorization {
  /** Selects identity fields, returning undefined for unrelated metadata. */
  select(headers: JobHeaders): JobHeaders | undefined;
  /** Returns identity headers for the current request. */
  capture(): JobHeaders;
  /** Sets the initial database scope before the worker's manager is created. */
  prepareSession?(): void;
  restore(auth: JobHeaders): Promise<void>;
}
