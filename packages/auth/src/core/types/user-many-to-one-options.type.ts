import type { TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@UserManyToOne()`. */
export type UserManyToOneOptions = Omit<
  TenantManyToOneOptions,
  "tenantFieldName"
>;
