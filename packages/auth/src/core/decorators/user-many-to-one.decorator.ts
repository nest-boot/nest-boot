import type { EntityCtor } from "@mikro-orm/core";
import { type BaseEntity, TenantManyToOne } from "@nest-boot/database";

import type { UserManyToOneOptions } from "../types/user-many-to-one-options.type.js";

/**
 * Declares a user-scoped composite `ManyToOne` relation (`ref: true`)
 * sharing `user_id` so PostgreSQL enforces same-user referential integrity.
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
