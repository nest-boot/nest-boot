import { File } from "../entities/file.entity.js";
import { FileReference } from "../entities/file-reference.entity.js";
import type { StorageEntities } from "../interfaces/storage-entities.interface.js";
import { File as WorkspaceFile } from "../workspace/entities/file.entity.js";
import { FileReference as WorkspaceFileReference } from "../workspace/entities/file-reference.entity.js";

/**
 * Resolves the two entity constructors shared by discovery and file operations.
 * @param entities - Optional application entity classes.
 * @returns Both resolved entity constructors.
 */
export function resolveStorageEntities(
  entities?: Partial<StorageEntities>,
): StorageEntities {
  if (
    (!entities?.File || entities.File === WorkspaceFile) &&
    (!entities?.FileReference ||
      entities.FileReference === WorkspaceFileReference)
  ) {
    return { File: WorkspaceFile, FileReference: WorkspaceFileReference };
  }
  const file = entities?.File ?? File;
  const reference = entities?.FileReference ?? FileReference;
  if (file !== File && !(file.prototype instanceof File)) {
    throw new TypeError("entities.File must extend BaseFile");
  }
  if (
    reference !== FileReference &&
    !(reference.prototype instanceof FileReference)
  ) {
    throw new TypeError("entities.FileReference must extend BaseFileReference");
  }
  if ((file === WorkspaceFile) !== (reference === WorkspaceFileReference)) {
    throw new TypeError(
      "Workspace and unscoped storage entities cannot be mixed",
    );
  }
  return { File: file, FileReference: reference };
}
