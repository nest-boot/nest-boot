import type { MixinTenantPropertyOptions } from "@nest-boot/database";

import type { WorkspaceMember } from "../entities/workspace-member.entity.js";

/** Configuration for `mixinWorkspaceMember`. */
export interface MixinWorkspaceMemberOptions {
  /** Optional supported `mixinTenant` property overrides for `workspaceMember` (e.g. `deleteRule`, `createForeignKeyConstraint`). */
  property?: Omit<
    MixinTenantPropertyOptions<WorkspaceMember, "workspaceMember">,
    "entity" | "name"
  >;
  /** Additional property decorators applied to `workspaceMember`. */
  decorators?: PropertyDecorator[];
  /**
   * Whether to attach the native PostgreSQL RLS policy scoped to `app.auth.workspace_member.id`.
   * Defaults to `true`.
   */
  policy?: boolean;
}
