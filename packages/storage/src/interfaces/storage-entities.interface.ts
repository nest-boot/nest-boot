import type { File } from "../entities/file.entity.js";
import type { FileReference } from "../entities/file-reference.entity.js";

/** Entity constructors used throughout the managed file lifecycle. */
export interface StorageEntities {
  File: typeof File;
  FileReference: typeof FileReference;
}
