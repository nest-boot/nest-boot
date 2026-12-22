import { EntityRepository, Repository } from "@nest-boot/database";

import { File } from "../entities/file.entity.js";

@Repository(File, { autoLoadEntity: false })
export class FileRepository extends EntityRepository<File> {
  private readonly usedLoader = this.createLoader<string, boolean>(
    async (em, ids, schema) => {
      const rows = await em.find(
        File,
        { id: { $in: [...new Set(ids)] } },
        { fields: ["id", "used"], disableIdentityMap: true, schema },
      );
      const used = new Set(rows.filter((row) => row.used).map((row) => row.id));
      return ids.map((id) => used.has(id));
    },
  );

  /**
   * Batches the lazy usage formula for files visible in this database session.
   * @param id - ID of the authorized file.
   * @returns Whether a visible attachment exists.
   */
  loadUsed(id: string): Promise<boolean> {
    return this.usedLoader(id);
  }
}
