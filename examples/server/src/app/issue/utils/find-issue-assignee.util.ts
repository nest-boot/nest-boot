import { type EntityManager, LockMode } from '@mikro-orm/core';
import {
  WorkspaceMember,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { BadRequestException } from '@nestjs/common';

/**
 * Resolves an active human workspace member who can be assigned to an issue.
 * @param em - The transactional entity manager.
 * @param workspaceId - The current workspace ID.
 * @param id - Optional assignee member ID, or null to unassign.
 * @returns The locked workspace member, or null when unassigned.
 */
export async function findIssueAssignee(
  em: EntityManager,
  workspaceId: string,
  id?: string | null,
): Promise<WorkspaceMember | null> {
  if (id == null) {
    return null;
  }
  const assignee = await em.findOne(
    WorkspaceMember,
    {
      id,
      workspace: workspaceId,
      status: WorkspaceMemberStatus.ACTIVE,
      type: WorkspaceMemberType.USER,
    },
    { lockMode: LockMode.PESSIMISTIC_READ },
  );
  if (!assignee) {
    throw new BadRequestException('Assignee is unavailable in this workspace');
  }
  return assignee;
}
