import { z } from "zod";

import { customFieldKeySchema } from "./custom-field-key.schema.js";

export const changeSchema = z
  .strictObject({
    definitionId: z.uuid().nullish(),
    key: customFieldKeySchema.nullish(),
    value: z.json().nullable(),
  })
  .refine(
    (x) => Boolean(x.definitionId) !== Boolean(x.key),
    "Supply either key or definitionId",
  );
export const changesSchema = z.array(changeSchema);
