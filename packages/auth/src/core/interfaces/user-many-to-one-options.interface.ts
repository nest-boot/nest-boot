import type { BaseEntity, TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@UserManyToOne()`. */
export interface UserManyToOneOptions<
  Target extends BaseEntity = BaseEntity,
  Owner extends object = object,
> extends Omit<
  TenantManyToOneOptions<Target, Owner>,
  | "tenantFieldName"
  | "referencedColumnName"
  | "referencedTenantColumnName"
  | "columnTypes"
> {
  /** Shared user SQL column name on both tables. Defaults to `"user_id"`. */
  userFieldName?: string;
}
