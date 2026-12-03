import type { EntityManager, LockMode } from "@mikro-orm/core";

import type { FileReferenceOwner } from "./file-reference-owner.interface.js";

export interface FileListOptions {
  owner?: FileReferenceOwner;
  em?: EntityManager;
  lockMode?: LockMode.PESSIMISTIC_READ;
}
