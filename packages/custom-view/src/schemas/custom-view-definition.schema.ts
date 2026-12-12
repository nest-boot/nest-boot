import { z } from "zod";

export const customViewNameSchema = z.string().trim().min(1).max(255);

export const customViewDefinitionSchema = z.strictObject({
  query: z.string().nullish(),
  filter: z.record(z.string(), z.json()).nullish(),
  orderBy: z
    .strictObject({ field: z.string(), direction: z.enum(["ASC", "DESC"]) })
    .nullish(),
});
