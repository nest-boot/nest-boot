import type { EntityCtor } from "@mikro-orm/core";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import type { WorkspaceMemberManyToOneOptions } from "../types/workspace-member-many-to-one-options.type.js";

/**
 * Maps a single-column Ref and enforces scope with a composite foreign key
 * sharing `workspace_member_id`.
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
