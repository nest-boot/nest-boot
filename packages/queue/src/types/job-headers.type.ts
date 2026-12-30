import type { z } from "zod";

import type { jobHeadersSchema } from "../schemas/job-headers.schema.js";

export type JobHeaders = z.infer<typeof jobHeadersSchema>;
