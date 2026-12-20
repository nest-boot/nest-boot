import type { EntityClass } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";

import { File } from "../entities/file.entity.js";

@Repository(File, { autoLoadEntity: false })
export class FileRepository extends EntityRepository<File> {
  /**
   * Creates a draft of a concrete file subtype before its storage key is assigned.
   * @template TFile - Concrete file entity.
   * @param type - Discriminator class to instantiate.
   * @returns An unpersisted file with an application-generated ID.
   */
  createDraft<TFile extends File>(type: EntityClass<TFile>): TFile {
    return this.getEntityManager().create(
      type,
      {},
      { partial: true, persist: false },
    );
  }
}
