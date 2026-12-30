import { isDeepStrictEqual } from "node:util";

import type { JobHeaders } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";

import { currentJobSubmitter } from "./current-job-submitter.util.js";

/**
 * Compares submission identity without granting access to other workspace history.
 * @param auth - Authorization headers from the producer result.
 * @returns Whether this request owns the submission receipt.
 */
export function isJobSubmitter(auth: JobHeaders): boolean {
  return (
    RequestContext.isActive() && isDeepStrictEqual(auth, currentJobSubmitter())
  );
}
