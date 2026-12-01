import type { MixinTenantPropertyOptions } from "@nest-boot/database";

import type { Workspace } from "../entities/workspace.entity.js";

/** Configuration for `mixinWorkspace`. */
export interface MixinWorkspaceOptions {
  /** Optional supported `mixinTenant` property overrides for `workspace` (e.g. `deleteRule`, `createForeignKeyConstraint`). */
  property?: Omit<
    MixinTenantPropertyOptions<Workspace, "workspace">,
    "entity" | "name"
  >;
  /** Additional property decorators applied to `workspace`. */
  decorators?: PropertyDecorator[];
  /**
   * Whether to attach the native PostgreSQL RLS policy scoped to `app.auth.workspace.id`.
   * Defaults to `true`.
   */
  policy?: boolean;
}
