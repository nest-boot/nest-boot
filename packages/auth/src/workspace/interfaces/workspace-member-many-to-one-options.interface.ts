import type { BaseEntity, TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@WorkspaceMemberManyToOne()`. */
export interface WorkspaceMemberManyToOneOptions<
  Target extends BaseEntity = BaseEntity,
  Owner extends object = object,
> extends Omit<
  TenantManyToOneOptions<Target, Owner>,
  | "tenantFieldName"
  | "referencedColumnName"
  | "referencedTenantColumnName"
  | "columnTypes"
> {
  /** Shared workspace-member SQL column name on both tables. Defaults to `"workspace_member_id"`. */
  workspaceMemberFieldName?: string;
}
