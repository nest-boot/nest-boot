import type { JobSchemaSource } from "../interfaces/job-schema-source.interface.js";

export type Schemas<Q extends JobSchemaSource> = NonNullable<Q["jobSchemas"]>;
