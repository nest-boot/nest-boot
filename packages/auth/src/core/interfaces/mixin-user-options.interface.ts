import type { MixinTenantPropertyOptions } from "@nest-boot/database";

import type { User } from "../entities/user.entity.js";

/** Configuration for `mixinUser`. */
export interface MixinUserOptions<
  TNullable extends boolean | undefined = false | undefined,
> {
  /** Optional supported `mixinTenant` property overrides for `user` (e.g. `nullable`, `deleteRule`, `createForeignKeyConstraint`). */
  property?: Omit<
    MixinTenantPropertyOptions<User, "user", TNullable>,
    "entity" | "name"
  >;
  /** Additional property decorators applied to `user`. */
  decorators?: PropertyDecorator[];
  /**
   * Whether to attach the native PostgreSQL RLS policy scoped to `app.auth.user.id`.
   * Defaults to `true`.
   */
  policy?: boolean;
}
