import type { EntityManager } from "@mikro-orm/core";

import { FileReferenceRepository } from "../repositories/file-reference.repository.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";

/**
 * Synchronizes all file references for an owner within its write transaction.
 * @param em - Entity manager for the operation.
 * @param owner - Resource whose references are being replaced.
 * @param fileIds - Complete set of referenced file IDs.
 */
export async function replaceFileReferences(
  em: EntityManager,
  owner: FileReferenceOwner,
  fileIds: readonly string[],
): Promise<void> {
  await FileReferenceRepository.replaceForOwner(em, owner, fileIds);
}
