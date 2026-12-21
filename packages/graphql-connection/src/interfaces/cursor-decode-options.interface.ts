import type { FieldType } from "mikro-orm-filter-query-schema";

/**
 * Expected sort field constraints for cursor payload validation.
 * @internal
 */
export interface CursorDecodeOptions {
  field?: string;
  type?: FieldType;
  nonNullable?: boolean;
}
