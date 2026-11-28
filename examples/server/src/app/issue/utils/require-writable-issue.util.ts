import { type EntityManager, LockMode } from '@mikro-orm/core';
import { ConflictException, NotFoundException } from '@nestjs/common';

import { Issue } from '../entities/issue.entity.js';

/**
 * Locks an Issue before changing its labels or comments.
 * @param em - Entity manager inside the write transaction.
 * @param workspaceId - Authenticated workspace identifier.
 * @param id - Issue identifier.
 * @returns The active issue locked for writing.
 */
export async function requireWritableIssue(
  em: EntityManager,
  workspaceId: string,
  id: string,
): Promise<Issue> {
  const issue = await em.findOne(
    Issue,
    { id, workspace: workspaceId },
    { lockMode: LockMode.PESSIMISTIC_WRITE },
  );
  if (!issue) {
    throw new NotFoundException('Issue not found');
  }
  if (issue.archivedAt || issue.deletedAt) {
    throw new ConflictException('Restore this issue before editing it');
  }
  return issue;
}
