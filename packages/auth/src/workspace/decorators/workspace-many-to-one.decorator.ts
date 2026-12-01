import type { EntityCtor } from "@mikro-orm/core";
import { TenantManyToOne } from "@nest-boot/database";

import type { WorkspaceManyToOneOptions } from "../interfaces/workspace-many-to-one-options.interface.js";

/**
 * Declares a workspace-scoped composite `ManyToOne` relation (`ref: true`)
 * sharing `workspace_id` so PostgreSQL enforces same-workspace referential
 * integrity.
 * @param entity - Target entity constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying `@TenantManyToOne` for `workspace_id`.
 */
export function WorkspaceManyToOne<
  Target extends object,
  Owner extends object = object,
>(
  entity: () => EntityCtor<Target>,
  options: WorkspaceManyToOneOptions<Target, Owner> = {},
): PropertyDecorator {
  const {
    workspaceFieldName = "workspace_id",
    referencedWorkspaceColumnName = workspaceFieldName,
    ...rest
  } = options;

  return TenantManyToOne(entity, {
    ...rest,
    tenantFieldName: workspaceFieldName,
    referencedTenantColumnName: referencedWorkspaceColumnName,
  });
}
