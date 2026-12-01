import type { EntityCtor } from "@mikro-orm/core";
import { TenantManyToOne } from "@nest-boot/database";

import type { WorkspaceMemberManyToOneOptions } from "../interfaces/workspace-member-many-to-one-options.interface.js";

/**
 * Declares a workspace-member-scoped composite `ManyToOne` relation
 * (`ref: true`) sharing `workspace_member_id` so PostgreSQL enforces
 * same-member referential integrity.
 * @param entity - Target entity constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying `@TenantManyToOne` for `workspace_member_id`.
 */
export function WorkspaceMemberManyToOne<
  Target extends object,
  Owner extends object = object,
>(
  entity: () => EntityCtor<Target>,
  options: WorkspaceMemberManyToOneOptions<Target, Owner> = {},
): PropertyDecorator {
  const {
    workspaceMemberFieldName = "workspace_member_id",
    referencedWorkspaceMemberColumnName = workspaceMemberFieldName,
    ...rest
  } = options;

  return TenantManyToOne(entity, {
    ...rest,
    tenantFieldName: workspaceMemberFieldName,
    referencedTenantColumnName: referencedWorkspaceMemberColumnName,
  });
}
