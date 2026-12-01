import type { MixinTenantPropertyOptions } from "@nest-boot/database";

import type { User } from "../entities/user.entity.js";

/** Configuration for `mixinUser`. */
export interface MixinUserOptions {
  /** Optional supported `mixinTenant` property overrides for `user` (e.g. `deleteRule`, `createForeignKeyConstraint`). */
  property?: Omit<MixinTenantPropertyOptions<User, "user">, "entity" | "name">;
  /** Additional property decorators applied to `user`. */
  decorators?: PropertyDecorator[];
  /**
   * Whether to attach the native PostgreSQL RLS policy scoped to `app.auth.user.id`.
   * Defaults to `true`.
   */
  policy?: boolean;
}
