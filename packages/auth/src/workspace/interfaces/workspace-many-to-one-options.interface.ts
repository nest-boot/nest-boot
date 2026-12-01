import type { TenantManyToOneOptions } from "@nest-boot/database";

/** Options for `@WorkspaceManyToOne()`. */
export interface WorkspaceManyToOneOptions<
  Target extends object = object,
  Owner extends object = object,
> extends Omit<
  TenantManyToOneOptions<Target, Owner>,
  "tenantFieldName" | "referencedTenantColumnName"
> {
  /** Shared workspace SQL column name on both tables. Defaults to `"workspace_id"`. */
  workspaceFieldName?: string;
  /** Referenced workspace SQL column name on the target table. Defaults to `workspaceFieldName`. */
  referencedWorkspaceColumnName?: string;
}
