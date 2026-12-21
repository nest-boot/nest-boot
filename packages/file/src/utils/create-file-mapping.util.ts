import { FileUsage } from "../entities/file-usage.entity.js";
import type { FileMappingOptions } from "../interfaces/file-mapping-options.interface.js";
import type { FileAttachmentEntity } from "../types/file-attachment-entity.type.js";
import { createManagedFileMapping } from "./create-managed-file-mapping.util.js";

/**
 * @param references - Explicit reference classes, as in FileModule.forFeature.
 * @param options - Enabled file scopes.
 * @returns Standalone ORM mapping including the virtual usage entity.
 */
export function createFileMapping(
  references: readonly FileAttachmentEntity[] = [],
  options: FileMappingOptions = {},
) {
  const mapping = createManagedFileMapping(references, options);
  return { ...mapping, entities: [...mapping.entities, FileUsage] };
}
