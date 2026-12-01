import type { TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@UserManyToOne()`. */
export interface UserManyToOneOptions<
  Target extends object = object,
  Owner extends object = object,
> extends Omit<
  TenantManyToOneOptions<Target, Owner>,
  "tenantFieldName" | "referencedTenantColumnName"
> {
  /** Shared user SQL column name on both tables. Defaults to `"user_id"`. */
  userFieldName?: string;
  /** Referenced user SQL column name on the target table. Defaults to `userFieldName`. */
  referencedUserColumnName?: string;
}
