import type { FieldType } from "mikro-orm-filter-query-schema";

/**
 * Expected sort field constraints for cursor payload validation.
 * @internal
 */
export interface CursorDecodeOptions {
  /** Discovered PostgreSQL type of the ID, including for secondary sorting. */
  idColumnType?: string;
  field?: string;
  type?: FieldType;
  nonNullable?: boolean;
}
