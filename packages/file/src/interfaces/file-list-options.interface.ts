import type { LockMode } from "@mikro-orm/core";

import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";

export interface FileListOptions {
  owner?: FileReferenceOwner;
  lockMode?: LockMode.PESSIMISTIC_READ;
}
