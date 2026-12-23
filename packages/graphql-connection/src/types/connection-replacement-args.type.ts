import type { RawQueryFragment } from "@mikro-orm/core";
import type {
  FieldType,
  ReplacementCallbackArgs,
} from "mikro-orm-filter-query-schema";

/**
 * Temporal callbacks can receive PostgreSQL expressions for relative dates.
 * @template Type - Declared connection field type.
 * @template IsArray - Whether array operators are available.
 */
export type ConnectionReplacementArgs<
  Type extends FieldType,
  IsArray extends boolean = boolean,
> = ReplacementCallbackArgs<
  Type,
  IsArray,
  Type extends "date" | "datetime" ? RawQueryFragment : never
>;
