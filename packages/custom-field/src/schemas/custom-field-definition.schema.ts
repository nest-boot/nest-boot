import { z } from "zod";

import { customFieldKeySchema } from "./custom-field-key.schema.js";

export const customFieldDefinitionSchema = z.strictObject({
  key: customFieldKeySchema,
  name: z.string().trim().min(1).max(240),
  description: z.string().max(4096).nullish(),
  position: z.string().max(256).nullish(),
});
