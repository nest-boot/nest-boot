import type { MixinTenantPropertyOptions } from "@nest-boot/database";

import type { WorkspaceMember } from "../entities/workspace-member.entity.js";

/** Configuration for `mixinWorkspaceMember`. */
export interface MixinWorkspaceMemberOptions<
  TNullable extends boolean | undefined = false | undefined,
> {
  /** Optional supported `mixinTenant` property overrides for `workspaceMember` (e.g. `nullable`, `deleteRule`, `createForeignKeyConstraint`). */
  property?: Omit<
    MixinTenantPropertyOptions<WorkspaceMember, "workspaceMember", TNullable>,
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
