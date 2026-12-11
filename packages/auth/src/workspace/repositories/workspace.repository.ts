import { type EntityManager, LockMode } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";
import { NotFoundException } from "@nestjs/common";

import { Workspace } from "../entities/workspace.entity.js";

@Repository(Workspace, { autoLoadEntity: false })
export class WorkspaceRepository extends EntityRepository<Workspace> {
  /**
   * Re-reads the workspace under a write lock on the caller's transaction.
   * @param workspace - Workspace whose child records will be changed.
   * @param tx - Active transaction that must hold the lock until the mutation commits.
   * @throws {NotFoundException} If the workspace no longer exists.
   */
  async lockForUpdate(workspace: Workspace, tx: EntityManager): Promise<void> {
    await tx.refreshOrFail(workspace, {
      filters: false,
      lockMode: LockMode.PESSIMISTIC_WRITE,
      populate: [],
      failHandler: () => new NotFoundException("Workspace not found"),
    });
  }
}
