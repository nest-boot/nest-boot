import { z } from "zod";

export const customViewNameSchema = z.string().trim().min(1).max(255);

export const customViewDefinitionSchema = z.strictObject({
  columns: z
    .array(z.string().min(1).max(128).regex(/^\S+$/u))
    .max(128)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate column IDs")
    .nullish(),
  query: z.string().nullish(),
  filter: z.record(z.string(), z.json()).nullish(),
  orderBy: z
    .strictObject({ field: z.string(), direction: z.enum(["ASC", "DESC"]) })
    .nullish(),
});
