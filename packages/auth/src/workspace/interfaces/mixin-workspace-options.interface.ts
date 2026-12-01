import type { ManyToOneOptions } from "@mikro-orm/core";
import type { TenantPolicyOptions } from "@nest-boot/database";

import type { Workspace } from "../entities/workspace.entity.js";

/** Configuration for `mixinWorkspace`. */
export interface MixinWorkspaceOptions {
  /** Optional MikroORM ManyToOne property overrides for `workspace` (e.g. `deleteRule`, `fieldName`, `index`). */
  property?: Omit<
    ManyToOneOptions<object, Workspace>,
    "entity" | "name" | "ref"
  >;
  /** Additional property decorators applied to `workspace`. */
  decorators?: PropertyDecorator[];
  /**
   * Native PostgreSQL RLS policy configuration.
   * Pass `false` to disable the policy, or an options object to customize it.
   * Defaults to `{ variable: "app.auth.workspace.id", roles: ["authenticated"], type: "permissive", command: "all" }`.
   */
  policy?: false | TenantPolicyOptions;
}
