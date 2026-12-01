import type { TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@WorkspaceManyToOne()`. */
export type WorkspaceManyToOneOptions = Omit<
  TenantManyToOneOptions,
  "tenantFieldName"
>;
