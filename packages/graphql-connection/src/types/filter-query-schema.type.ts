import type { ObjectQuery } from "@mikro-orm/core";
import type { ZodType } from "zod";

/**
 * Validates connection filters and maps public fields to entity predicates.
 * @template Entity - The filtered entity.
 */
export type FilterQuerySchema<Entity extends object> = ZodType<
  ObjectQuery<Entity>
>;
