import type { JobHeaders } from "../types/job-headers.type.js";

/** Serialized BullMQ data, before the processor's payload transforms. */
export interface JobData<Payload = Record<string, unknown>> {
  payload: Payload;
  headers: JobHeaders;
}
