import type { z } from "zod";

import type { jobContextSchema } from "../schemas/job-context.schema.js";

export type JobAuth = NonNullable<z.infer<typeof jobContextSchema>["auth"]>;
