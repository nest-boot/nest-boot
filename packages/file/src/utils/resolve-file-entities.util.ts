import { File } from "../entities/file.entity.js";
import { FileReference } from "../entities/file-reference.entity.js";
import type { FileEntities } from "../interfaces/file-entities.interface.js";
import { File as WorkspaceFile } from "../workspace/entities/file.entity.js";
import { FileReference as WorkspaceFileReference } from "../workspace/entities/file-reference.entity.js";

/**
 * Resolves the two entity constructors shared by discovery and file operations.
 * @param entities - Optional application entity classes.
 * @returns Both resolved entity constructors.
 */
export function resolveFileEntities(
  entities?: Partial<FileEntities>,
): FileEntities {
  const workspaceFile =
    entities?.File &&
    (entities.File === WorkspaceFile ||
      entities.File.prototype instanceof WorkspaceFile);
  const workspaceReference =
    entities?.FileReference &&
    (entities.FileReference === WorkspaceFileReference ||
      entities.FileReference.prototype instanceof WorkspaceFileReference);
  if (
    workspaceFile !== undefined &&
    workspaceReference !== undefined &&
    workspaceFile !== workspaceReference
  ) {
    throw new TypeError("Workspace and unscoped file entities cannot be mixed");
  }
  const scoped = workspaceFile ?? workspaceReference ?? true;
  const file = entities?.File ?? (scoped ? WorkspaceFile : File);
  const reference =
    entities?.FileReference ??
    (scoped ? WorkspaceFileReference : FileReference);
  if (file !== File && !(file.prototype instanceof File)) {
    throw new TypeError("entities.File must extend BaseFile");
  }
  if (
    reference !== FileReference &&
    !(reference.prototype instanceof FileReference)
  ) {
    throw new TypeError("entities.FileReference must extend BaseFileReference");
  }
  return { File: file, FileReference: reference };
}
