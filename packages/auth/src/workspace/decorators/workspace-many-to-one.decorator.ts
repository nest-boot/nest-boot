import type { EntityCtor } from "@mikro-orm/core";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import type { WorkspaceManyToOneOptions } from "../types/workspace-many-to-one-options.type.js";

/**
 * Declares a workspace-scoped composite `ManyToOne` relation (`ref: true`)
 * sharing `workspace_id` so PostgreSQL enforces same-workspace referential
 * integrity.
 * @param entity - Target `BaseEntity` constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying `@TenantManyToOne` for `workspace_id`.
 */
export function WorkspaceManyToOne<Target extends BaseEntity>(
  entity: () => EntityCtor<Target>,
  options: WorkspaceManyToOneOptions = {},
): PropertyDecorator {
  return TenantManyToOne(entity, {
    ...options,
    tenantFieldName: "workspace_id",
  });
}
