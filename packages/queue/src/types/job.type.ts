import type { Job as BullmqJob } from "bullmq";
import type { input } from "zod";

import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";
import type { JobName } from "./job-name.type.js";
import type { Result } from "./result.type.js";
import type { Schemas } from "./schemas.type.js";

/** Discriminated Job union using the original data and result schema inputs. */
export type Job<
  Q extends JobSchemaSource,
  N extends JobName<Q> = JobName<Q>,
> = {
  [K in N]: BullmqJob<input<Schemas<Q>[K]["data"]>, Result<Schemas<Q>[K]>, K>;
}[N];
