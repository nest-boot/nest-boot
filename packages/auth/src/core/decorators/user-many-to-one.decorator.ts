import type { EntityCtor } from "@mikro-orm/core";
import { TenantManyToOne } from "@nest-boot/database";

import type { UserManyToOneOptions } from "../interfaces/user-many-to-one-options.interface.js";

/**
 * Declares a user-scoped composite `ManyToOne` relation (`ref: true`)
 * sharing `user_id` so PostgreSQL enforces same-user referential integrity.
 * @param entity - Target entity constructor thunk.
 * @param options - Optional relation overrides.
 * @returns Property decorator applying `@TenantManyToOne` for `user_id`.
 */
export function UserManyToOne<
  Target extends object,
  Owner extends object = object,
>(
  entity: () => EntityCtor<Target>,
  options: UserManyToOneOptions<Target, Owner> = {},
): PropertyDecorator {
  const {
    userFieldName = "user_id",
    referencedUserColumnName = userFieldName,
    ...rest
  } = options;

  return TenantManyToOne(entity, {
    ...rest,
    tenantFieldName: userFieldName,
    referencedTenantColumnName: referencedUserColumnName,
  });
}
