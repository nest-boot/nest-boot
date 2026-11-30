import type { JobSchema } from "../interfaces/job-schema.interface.js";

/** Allowed job names and their data/result contracts. */
export type JobSchemas = Record<string, JobSchema>;
