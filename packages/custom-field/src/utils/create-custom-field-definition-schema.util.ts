import { z } from "zod";

import { customFieldKeySchema } from "../schemas/custom-field-key.schema.js";
import { postgresStringSchema } from "../schemas/postgres-string.schema.js";

/**
 * @param isRoleDefined - Checks role names against the current application.
 * @returns Definition input schema shared by creates and partial updates.
 */
export function createCustomFieldDefinitionSchema(
  isRoleDefined: (role: string) => boolean,
) {
  const roles = z
    .array(z.string().refine(isRoleDefined, "Unknown workspace role"))
    .nullish();
  return z.strictObject({
    key: customFieldKeySchema,
    name: postgresStringSchema.trim().min(1).max(240),
    description: postgresStringSchema.max(4096).nullish(),
    readRoles: roles,
    writeRoles: roles,
    position: postgresStringSchema.max(256).nullish(),
  });
}
