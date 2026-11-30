import type { JobSchemas } from "../types/job-schemas.type.js";

/** Queue instance whose job contracts are inferred from its property. */
export interface JobSchemaSource {
  readonly jobSchemas?: JobSchemas;
}
