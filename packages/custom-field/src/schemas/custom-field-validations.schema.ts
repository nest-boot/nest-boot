import { z } from "zod";

import { customFieldOwnerNameSchema } from "./custom-field-owner-name.schema.js";

export const rules = z.strictObject({
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  regex: z.string().max(512).optional(),
  target_entity_type: customFieldOwnerNameSchema.optional(),
  options: z
    .array(
      z.strictObject({
        id: z.string().min(1).max(100),
        label: z.string().min(1).max(200),
        color: z.string().max(80).optional(),
      }),
    )
    .max(256)
    .optional(),
});
