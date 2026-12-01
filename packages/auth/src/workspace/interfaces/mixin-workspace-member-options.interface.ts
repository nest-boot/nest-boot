import type { ManyToOneOptions } from "@mikro-orm/core";
import type { TenantPolicyOptions } from "@nest-boot/database";

import type { WorkspaceMember } from "../entities/workspace-member.entity.js";

/** Configuration for `mixinWorkspaceMember`. */
export interface MixinWorkspaceMemberOptions {
  /** Optional MikroORM ManyToOne property overrides for `workspaceMember` (e.g. `deleteRule`, `fieldName`, `index`). */
  property?: Omit<
    ManyToOneOptions<object, WorkspaceMember>,
    "entity" | "name" | "ref"
  >;
  /** Additional property decorators applied to `workspaceMember`. */
  decorators?: PropertyDecorator[];
  /**
   * Native PostgreSQL RLS policy configuration.
   * Pass `false` to disable the policy, or an options object to customize it.
   * Defaults to `{ variable: "app.auth.workspace_member.id", roles: ["authenticated"], type: "permissive", command: "all" }`.
   */
  policy?: false | TenantPolicyOptions;
}
