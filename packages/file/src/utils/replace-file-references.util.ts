import { type EntityManager, ref, wrap } from "@mikro-orm/core";

import type { FileReferenceOwner } from "../interfaces/file-reference-owner.interface.js";
import { File } from "../workspace/entities/file.entity.js";
import { FileReference } from "../workspace/entities/file-reference.entity.js";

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
  await em.flush();
  const ownerType = wrap(owner, true).__meta.tableName;
  const ownerId = owner.id;
  const current = await em.find(FileReference, {
    ownerType,
    ownerId,
  });
  const requested = new Set(fileIds);
  for (const reference of current) {
    if (!requested.delete(reference.file.id)) {
      em.remove(reference);
    }
  }
  for (const file of requested) {
    const reference = new FileReference();
    reference.setOwner(owner);
    reference.file = ref(em.getReference(File, file));
    em.persist(reference);
  }
}
