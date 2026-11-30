import type { JobsOptions } from "bullmq";
import type { input } from "zod";

import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";
import type { JobName } from "./job-name.type.js";
import type { Schemas } from "./schemas.type.js";

/** Correlated name/data tuples prevent mismatching union-typed arguments. */
export type QueueAddArgs<Q extends JobSchemaSource> = {
  [K in JobName<Q>]: [
    name: K,
    data: input<Schemas<Q>[K]["data"]>,
    opts?: JobsOptions,
  ];
}[JobName<Q>];
