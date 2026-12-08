import { generatePositions } from '@nest-boot/database';
import { BadRequestException, ConflictException } from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';

import type { MoveIssueInput } from '../dtos/move-issue.input.js';
import type { Issue } from '../entities/issue.entity.js';
import type { IssueRepository } from '../repositories/issue.repository.js';

/**
 * Reorders an active sibling sub-issue relative to another active sibling under the same parent.
 * @param issueRepository - Issue repository within the active transaction.
 * @param workspaceId - Current workspace ID.
 * @param issue - Locked issue entity being moved.
 * @param input - Anchor specification (`beforeId` or `afterId`).
 * @returns The updated issue with its new `subIssuePosition`.
 */
export async function moveSubIssuePosition(
  issueRepository: IssueRepository,
  workspaceId: string,
  issue: Issue,
  input: MoveIssueInput,
): Promise<Issue> {
  const { beforeId, afterId } = input;
  const anchorId = beforeId ?? afterId;
  if (!anchorId) {
    throw new BadRequestException(
      'Provide one sibling sub-issue as a move anchor',
    );
  }
  if (issue.archivedAt || issue.trashedAt) {
    throw new ConflictException('Restore this issue before moving it');
  }
  const parentId = issue.parent?.id ?? null;
  if (!parentId || issue.subIssuePosition == null) {
    throw new BadRequestException('Issue is not a sub-issue');
  }
  const anchor = await issueRepository.findOne(
    {
      id: anchorId,
      workspace: workspaceId,
      parent: { id: parentId, workspace: workspaceId },
      archivedAt: null,
      trashedAt: null,
    },
    { fields: ['subIssuePosition'] },
  );
  if (!anchor?.subIssuePosition) {
    throw new BadRequestException(
      'Move anchor must be an active sibling sub-issue',
    );
  }
  const before = beforeId != null;
  const neighbor = await issueRepository.findOne(
    {
      workspace: workspaceId,
      parent: { id: parentId, workspace: workspaceId },
      subIssuePosition: before
        ? { $lt: anchor.subIssuePosition }
        : { $gt: anchor.subIssuePosition },
    },
    {
      fields: ['subIssuePosition'],
      orderBy: { subIssuePosition: before ? 'desc' : 'asc' },
    },
  );
  if (neighbor?.id !== issue.id) {
    const [subIssuePosition] = generatePositions(
      before
        ? (neighbor?.subIssuePosition ?? undefined)
        : anchor.subIssuePosition,
      before
        ? anchor.subIssuePosition
        : (neighbor?.subIssuePosition ?? undefined),
    );
    issue.subIssuePosition = subIssuePosition;
    issue.lastModifiedAt = new Date();
    issue.lastModifiedBy = getAuditActor();
  }
  return issue;
}
