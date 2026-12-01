import type { EntityCtor } from "@mikro-orm/core";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import type { WorkspaceMemberManyToOneOptions } from "../types/workspace-member-many-to-one-options.type.js";

/**
 * Declares a workspace-member-scoped composite `ManyToOne` relation
 * (`ref: true`) sharing `workspace_member_id` so PostgreSQL enforces
 * same-member referential integrity.
 * @param entity - Target `BaseEntity` constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying `@TenantManyToOne` for `workspace_member_id`.
 */
export function WorkspaceMemberManyToOne<Target extends BaseEntity>(
  entity: () => EntityCtor<Target>,
  options: WorkspaceMemberManyToOneOptions = {},
): PropertyDecorator {
  return TenantManyToOne(entity, {
    ...options,
    tenantFieldName: "workspace_member_id",
  });
}
