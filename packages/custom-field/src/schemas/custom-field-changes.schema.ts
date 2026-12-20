import { z } from "zod";

import { customFieldKeySchema } from "./custom-field-key.schema.js";

export const changeSchema = z
  .strictObject({
    definitionId: z.string().nullish(),
    key: customFieldKeySchema.nullish(),
    value: z
      .string()
      .nullable()
      .describe(
        "Use plain text for text, dates and URLs, JSON text for other types, or null to clear the field.",
      ),
  })
  .refine(
    (x) => (x.definitionId != null) !== (x.key != null),
    "Supply either key or definitionId",
  );
export const changesSchema = z.array(changeSchema);
