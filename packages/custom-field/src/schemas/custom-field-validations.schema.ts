import { z } from "zod";

import { scalarSchemas } from "../schemas/custom-field-scalar.schema.js";
import { postgresStringSchema } from "./postgres-string.schema.js";

export const rules = z.strictObject({
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  regex: postgresStringSchema.max(512).optional(),
  options: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(100).pipe(scalarSchemas.text),
        label: postgresStringSchema.min(1).max(200),
        color: postgresStringSchema.max(80).optional(),
      }),
    )
    .min(1)
    .max(128)
    .optional(),
});
