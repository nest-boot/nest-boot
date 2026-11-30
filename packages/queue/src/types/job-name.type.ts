import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";
import type { Schemas } from "./schemas.type.js";

/** Allowed job names inferred from a queue instance. */
export type JobName<Q extends JobSchemaSource> = Extract<
  keyof Schemas<Q>,
  string
>;
