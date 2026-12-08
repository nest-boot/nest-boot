import { type EntityManager, LockMode } from "@mikro-orm/core";
import { NotFoundException } from "@nestjs/common";

import { authorize } from "../../common/utils/authorize.util.js";
import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";

interface MutateLockedWorkspaceMemberOptions {
  em: EntityManager;
  workspace: Workspace;
  member: WorkspaceMember;
  action: string;
  refresh?: boolean;
  mutate: (tx: EntityManager, lockedWorkspaceMember: WorkspaceMember) => void;
}

/**
 * Re-reads and locks a workspace member row, then applies and flushes a mutation.
 * @param options - Locking and mutation configuration.
 * @returns Updated workspace membership.
 */
export async function mutateLockedWorkspaceMember(
  options: MutateLockedWorkspaceMemberOptions,
): Promise<WorkspaceMember> {
  const { em, workspace, member, action, refresh, mutate } = options;
  return await em.transactional(
    async (tx) => {
      const lockOptions = refresh
        ? { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
        : { lockMode: LockMode.PESSIMISTIC_WRITE };
      const lockedWorkspaceMember = await tx.findOne(
        WorkspaceMember,
        { id: member.id, workspace },
        lockOptions,
      );
      if (!lockedWorkspaceMember) {
        throw new NotFoundException("Workspace member not found");
      }
      authorize(action, lockedWorkspaceMember);
      mutate(tx, lockedWorkspaceMember);
      await tx.flush();
      return lockedWorkspaceMember;
    },
    { clear: true },
  );
}
