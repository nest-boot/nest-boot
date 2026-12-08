import { type EntityManager, LockMode } from "@mikro-orm/core";
import { NotFoundException } from "@nestjs/common";

import type { Workspace } from "../entities/workspace.entity.js";

/**
 * Acquires a pessimistic write lock on the workspace row.
 * @param em - Transactional entity manager.
 * @param workspace - Workspace row to lock before mutating child records.
 */
export async function lockWorkspace(
  em: EntityManager,
  workspace: Workspace,
): Promise<void> {
  await em.refreshOrFail(workspace, {
    filters: false,
    lockMode: LockMode.PESSIMISTIC_WRITE,
    populate: [],
    failHandler: () => new NotFoundException("Workspace not found"),
  });
}
