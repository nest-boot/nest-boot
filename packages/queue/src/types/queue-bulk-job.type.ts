import type { BulkJobOptions } from "bullmq";
import type { input } from "zod";

import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";
import type { JobName } from "./job-name.type.js";
import type { Schemas } from "./schemas.type.js";

/** One entry of addBulk, keeping its name and data correlated. */
export type QueueBulkJob<Q extends JobSchemaSource> = {
  [K in JobName<Q>]: {
    name: K;
    data: input<Schemas<Q>[K]["data"]>;
    opts?: BulkJobOptions;
  };
}[JobName<Q>];
