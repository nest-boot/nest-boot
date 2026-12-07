import type { User, WithUser, WithWorkspace, Workspace } from "@nest-boot/auth";
import type { BaseEntity } from "@nest-boot/database";

/** Resource that can own persisted file references within a user or workspace scope. */
export type FileReferenceOwner =
  | (BaseEntity & WithUser)
  | (BaseEntity & WithWorkspace)
  | User
  | Workspace;
