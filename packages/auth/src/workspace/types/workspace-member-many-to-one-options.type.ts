import type { TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@WorkspaceMemberManyToOne()`. */
export type WorkspaceMemberManyToOneOptions = Omit<
  TenantManyToOneOptions,
  "tenantFieldName"
>;
