import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";
import type { JobName } from "./job-name.type.js";
import type { Result } from "./result.type.js";
import type { Schemas } from "./schemas.type.js";

/** Allowed handler return values, stored unchanged after validation. */
export type JobResult<
  Q extends JobSchemaSource,
  N extends JobName<Q> = JobName<Q>,
> = {
  [K in N]: Result<Schemas<Q>[K]>;
}[N];
