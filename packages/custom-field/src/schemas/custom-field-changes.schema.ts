import { z } from "zod";

import { customFieldJsonSchema } from "./custom-field-json.schema.js";
import { customFieldKeySchema } from "./custom-field-key.schema.js";

export const changeSchema = z
  .strictObject({
    definitionId: z.uuid().nullish(),
    key: customFieldKeySchema.nullish(),
    value: customFieldJsonSchema.nullable(),
  })
  .refine(
    (x) => Boolean(x.definitionId) !== Boolean(x.key),
    "Supply either key or definitionId",
  );
export const changesSchema = z.array(changeSchema);
