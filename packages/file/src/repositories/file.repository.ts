import type { FilterObject, FilterQuery } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";

import { File } from "../entities/file.entity.js";
import { FileStatus } from "../enums/file-status.enum.js";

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
   * Starts or resumes an import and reads its source in the same statement.
   * @param id - File to import.
   * @param importable - Eligibility criteria for configured file scopes.
   * @returns The persisted source and creation time, or undefined if no longer eligible.
   */
  async startImport(id: string, importable: FilterQuery<File>) {
    const where: FilterQuery<File> = { $and: [{ id }, importable] };
    const condition = await this.em.applyFilters(
      File,
      where,
      { activeFile: false },
      "update",
    );
    const row = await this.createQueryBuilder()
      // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Return the source from the same conditional state change.
      .update({ status: FileStatus.PROCESSING })
      .where((condition ?? where) as FilterObject<File>)
      .returning(["originalSource", "createdAt"])
      .execute<
        { originalSource: string | null; createdAt: Date | string } | undefined
      >("get");
    return (
      row && {
        originalSource: row.originalSource,
        createdAt: new Date(row.createdAt),
      }
    );
  }

  /**
   * Marks a still-eligible import as failed without overwriting a concurrent transition.
   * @param id - File to mark as failed.
   * @param importable - Eligibility criteria for configured file scopes.
   * @param observed - State seen before querying Redis during reconciliation.
   * @returns The number of files changed.
   */
  failImport(
    id: string,
    importable: FilterQuery<File>,
    observed?: Pick<File, "status" | "updatedAt">,
  ) {
    // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Check eligibility at write time after the external call.
    return this.nativeUpdate(
      { $and: [{ ...observed, id }, importable] },
      { status: FileStatus.FAILED, originalSource: null },
      { filters: { activeFile: false } },
    );
  }

  /**
   * Batches the lazy usage formula for files visible in this database session.
   * @param id - ID of the authorized file.
   * @returns Whether a visible attachment exists.
   */
  loadUsed(id: string): Promise<boolean> {
    return this.usedLoader(id);
  }
}
