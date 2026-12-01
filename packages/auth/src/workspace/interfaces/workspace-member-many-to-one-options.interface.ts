import type { TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@WorkspaceMemberManyToOne()`. */
export interface WorkspaceMemberManyToOneOptions<
  Target extends object = object,
  Owner extends object = object,
> extends Omit<
  TenantManyToOneOptions<Target, Owner>,
  "tenantFieldName" | "referencedTenantColumnName"
> {
  /** Shared workspace-member SQL column name on both tables. Defaults to `"workspace_member_id"`. */
  workspaceMemberFieldName?: string;
  /** Referenced workspace-member SQL column name on the target table. Defaults to `workspaceMemberFieldName`. */
  referencedWorkspaceMemberColumnName?: string;
}
