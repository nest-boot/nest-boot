import type { WithWorkspace, Workspace } from "@nest-boot/auth";
import type { BaseEntity } from "@nest-boot/database";

/** Resource that can own persisted workspace-scoped file references. */
export type WorkspaceFileReferenceOwner =
  | (BaseEntity & WithWorkspace)
  | Workspace;
