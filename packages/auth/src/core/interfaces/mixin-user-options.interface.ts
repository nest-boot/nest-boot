import type { ManyToOneOptions } from "@mikro-orm/core";
import type { TenantPolicyOptions } from "@nest-boot/database";

import type { User } from "../entities/user.entity.js";

/** Configuration for `mixinUser`. */
export interface MixinUserOptions {
  /** Optional MikroORM ManyToOne property overrides for `user` (e.g. `deleteRule`, `fieldName`, `index`). */
  property?: Omit<ManyToOneOptions<object, User>, "entity" | "name" | "ref">;
  /** Additional property decorators applied to `user`. */
  decorators?: PropertyDecorator[];
  /**
   * Native PostgreSQL RLS policy configuration.
   * Pass `false` to disable the policy, or an options object to customize it.
   * Defaults to `{ variable: "app.auth.user.id", roles: ["authenticated"], type: "permissive", command: "all" }`.
   */
  policy?: false | TenantPolicyOptions;
}
