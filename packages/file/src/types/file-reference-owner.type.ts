import type { UserFileReferenceOwner } from "./user-file-reference-owner.type.js";
import type { WorkspaceFileReferenceOwner } from "./workspace-file-reference-owner.type.js";

/** Resource that can own persisted file references within a user or workspace scope. */
export type FileReferenceOwner =
  | UserFileReferenceOwner
  | WorkspaceFileReferenceOwner;
