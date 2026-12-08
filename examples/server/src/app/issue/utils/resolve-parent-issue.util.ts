import { type EntityManager, LockMode } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';
import { BadRequestException } from '@nestjs/common';

import type { Issue } from '../entities/issue.entity.js';
import type { IssueRepository } from '../repositories/issue.repository.js';

/**
 * Resolves and validates an active parent issue within the workspace while preventing hierarchy cycles.
 * @param em - The transactional entity manager.
 * @param issueRepository - The issue repository for the current transaction.
 * @param workspaceId - The current workspace ID.
 * @param parentId - Optional parent issue ID, or null to clear the parent.
 * @param currentIssueId - Optional ID of the issue being updated, used for cycle detection.
 * @returns The validated parent issue, or null when no parent is set.
 */
export async function resolveParentIssue(
  em: EntityManager,
  issueRepository: IssueRepository,
  workspaceId: string,
  parentId: string | null | undefined,
  currentIssueId?: string,
): Promise<Issue | null> {
  if (parentId == null) {
    return null;
  }
  if (currentIssueId && parentId === currentIssueId) {
    throw new BadRequestException('Issue hierarchy cannot contain cycles');
  }
  const parent = await issueRepository.findOne(
    {
      id: parentId,
      workspace: workspaceId,
      archivedAt: null,
      trashedAt: null,
    },
    { lockMode: LockMode.PESSIMISTIC_READ },
  );
  if (!parent) {
    throw new BadRequestException(
      'Parent issue is unavailable in this workspace',
    );
  }
  if (currentIssueId) {
    const visited = new Set<string>([currentIssueId]);
    let cursorId: string | null = parent.parent?.id ?? null;
    while (cursorId != null) {
      if (visited.has(cursorId)) {
        throw new BadRequestException('Issue hierarchy cannot contain cycles');
      }
      visited.add(cursorId);
      const row = await (em as SqlEntityManager).execute<{
        parent_id: string | null;
      }>(
        'select parent_id from issue where workspace_id = ? and id = ?',
        [workspaceId, cursorId],
        'get',
      );
      cursorId = row?.parent_id ?? null;
    }
  }
  return parent;
}
