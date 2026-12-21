import type { LockMode } from "@mikro-orm/core";

export interface FileListOptions {
  lockMode?: LockMode.PESSIMISTIC_READ;
}
