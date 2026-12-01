import type {
  MixinTenantPropertyOptions,
  TenantPolicyOptions,
} from "@nest-boot/database";

import type { User } from "../entities/user.entity.js";

/** Configuration for `mixinUser`. */
export interface MixinUserOptions {
  /** Optional supported `mixinTenant` property overrides for `user` (e.g. `deleteRule`, `fieldName`, `index`). */
  property?: Omit<MixinTenantPropertyOptions<User, "user">, "entity" | "name">;
  /** Additional property decorators applied to `user`. */
  decorators?: PropertyDecorator[];
  /**
   * Native PostgreSQL RLS policy configuration.
   * Pass `false` to disable the policy, or an options object to customize it.
   * Defaults to `{ variable: "app.auth.user.id", roles: ["authenticated"], type: "permissive", command: "all" }`.
   */
  policy?: false | TenantPolicyOptions;
}
