import type { EntityCtor } from "@mikro-orm/core";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import type { WorkspaceManyToOneOptions } from "../types/workspace-many-to-one-options.type.js";

/**
 * Maps a single-column Ref and enforces scope with a composite foreign key
 * sharing `workspace_id`.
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
