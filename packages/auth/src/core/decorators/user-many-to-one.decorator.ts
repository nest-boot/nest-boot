import type { EntityCtor } from "@mikro-orm/core";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import type { UserManyToOneOptions } from "../types/user-many-to-one-options.type.js";

/**
 * Maps a single-column Ref and enforces scope with a composite foreign key
 * sharing `user_id`.
 * @param entity - Target `BaseEntity` constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying `@TenantManyToOne` for `user_id`.
 */
export function UserManyToOne<Target extends BaseEntity>(
  entity: () => EntityCtor<Target>,
  options: UserManyToOneOptions = {},
): PropertyDecorator {
  return TenantManyToOne(entity, {
    ...options,
    tenantFieldName: "user_id",
  });
}
