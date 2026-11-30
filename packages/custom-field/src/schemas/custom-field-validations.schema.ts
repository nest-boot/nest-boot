import { z } from "zod";

import { scalarSchemas } from "./custom-field-scalar.schema.js";

export const rules = z.strictObject({
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  regex: z.string().max(512).optional(),
  options: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(100).pipe(scalarSchemas.text),
        label: z.string().min(1).max(200),
        color: z.string().max(80).optional(),
      }),
    )
    .min(1)
    .max(128)
    .optional(),
});
