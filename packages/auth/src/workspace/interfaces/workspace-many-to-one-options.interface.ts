import type { BaseEntity, TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@WorkspaceManyToOne()`. */
export interface WorkspaceManyToOneOptions<
  Target extends BaseEntity = BaseEntity,
  Owner extends object = object,
> extends Omit<
  TenantManyToOneOptions<Target, Owner>,
  | "tenantFieldName"
  | "referencedColumnName"
  | "referencedTenantColumnName"
  | "columnTypes"
> {
  /** Shared workspace SQL column name on both tables. Defaults to `"workspace_id"`. */
  workspaceFieldName?: string;
}
