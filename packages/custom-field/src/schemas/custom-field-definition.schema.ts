import { WorkspaceRole } from "@nest-boot/auth";
import { z } from "zod";

import { customFieldKeySchema } from "./custom-field-key.schema.js";

// Auth populates the role enum during application startup.
const roles = z
  .array(
    z
      .string()
      .refine(
        (role) => Object.values(WorkspaceRole).includes(role),
        "Unknown workspace role",
      ),
  )
  .nullish();

export const customFieldDefinitionSchema = z.strictObject({
  key: customFieldKeySchema,
  name: z.string().trim().min(1).max(240),
  description: z.string().max(4096).nullish(),
  readRoles: roles,
  writeRoles: roles,
  position: z.string().max(256).nullish(),
});
