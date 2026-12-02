import type { MixinTenantPropertyOptions } from "@nest-boot/database";

import type { Workspace } from "../entities/workspace.entity.js";

/** Configuration for `mixinWorkspace`. */
export interface MixinWorkspaceOptions<
  TNullable extends boolean | undefined = false | undefined,
> {
  /** Optional supported `mixinTenant` property overrides for `workspace` (e.g. `nullable`, `deleteRule`, `createForeignKeyConstraint`). */
  property?: Omit<
    MixinTenantPropertyOptions<Workspace, "workspace", TNullable>,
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
