import type { input } from "zod";

import type { JobSchema } from "../interfaces/job-schema.interface.js";

export type Result<S extends JobSchema> = "result" extends keyof S
  ? input<NonNullable<S["result"]>>
  : ReturnType<() => void>;
