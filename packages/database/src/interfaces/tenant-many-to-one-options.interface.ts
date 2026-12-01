import type { ManyToOneOptions } from "@mikro-orm/core";

/** Options for `@TenantManyToOne()`. */
export interface TenantManyToOneOptions<
  Target extends object = object,
  Owner extends object = object,
> extends Omit<
  ManyToOneOptions<Owner, Target>,
  | "entity"
  | "ref"
  | "joinColumns"
  | "referencedColumnNames"
  | "ownColumns"
  | "fieldName"
  | "fieldNames"
  | "columnTypes"
> {
  /** Local SQL column name for the referenced entity's primary key. Defaults to `<snake_case(propertyName)>_id`. */
  fieldName?: string;
  /** Shared tenant SQL column name on both tables. Defaults to `"tenant_id"`. */
  tenantFieldName?: string;
  /** Referenced primary key SQL column name on the target table. Defaults to `"id"`. */
  referencedColumnName?: string;
  /** Referenced tenant SQL column name on the target table. Defaults to `tenantFieldName`. */
  referencedTenantColumnName?: string;
  /** SQL column types for `[ownColumn, tenantColumn]`. Defaults to `["uuid", "uuid"]`. */
  columnTypes?: [string, string];
}
