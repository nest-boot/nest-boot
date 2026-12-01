import { z } from "zod";

import type { changeSchema } from "../schemas/custom-field-changes.schema.js";

export type CustomFieldChange = z.infer<typeof changeSchema>;
