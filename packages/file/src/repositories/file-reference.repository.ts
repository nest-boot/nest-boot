import { type EntityManager, ref, wrap } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";

import { File } from "../entities/file.entity.js";
import { FileReference } from "../entities/file-reference.entity.js";
import type { FileReferenceOwner } from "../types/file-reference-owner.type.js";

@Repository(FileReference, { autoLoadEntity: false })
export class FileReferenceRepository extends EntityRepository<FileReference> {
  /**
   * Synchronizes all file references for an owner within its write transaction.
   * @param em - Entity manager for the operation.
   * @param owner - Resource whose references are being replaced.
   * @param fileIds - Complete set of referenced file IDs.
   */
  static async replaceForOwner(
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
      const reference = em.create(
        FileReference,
        { file: ref(em.getReference(File, file)) },
        { partial: true, persist: false },
      );
      reference.setOwner(owner);
      em.persist(reference);
    }
  }
}
