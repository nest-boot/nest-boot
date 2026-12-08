import { generatePositions } from '@nest-boot/database';
import { BadRequestException, ConflictException } from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';

import type { MoveIssueInput } from '../dtos/move-issue.input.js';
import type { Issue } from '../entities/issue.entity.js';
import type { IssueRepository } from '../repositories/issue.repository.js';

/**
 * Reorders an active issue relative to another active issue within the workspace's manual order.
 * @param issueRepository - Issue repository within the active transaction.
 * @param workspaceId - Current workspace ID.
 * @param issue - Locked issue entity being moved.
 * @param input - Anchor specification (`beforeId` or `afterId`).
 * @returns The updated issue with its new global `position`.
 */
export async function moveIssuePosition(
  issueRepository: IssueRepository,
  workspaceId: string,
  issue: Issue,
  input: MoveIssueInput,
): Promise<Issue> {
  const { beforeId, afterId } = input;
  const anchorId = beforeId ?? afterId;
  if (!anchorId) {
    throw new BadRequestException('Provide one other issue as a move anchor');
  }
  if (issue.archivedAt || issue.trashedAt) {
    throw new ConflictException('Restore this issue before moving it');
  }
  const anchor = await issueRepository.findOne(
    {
      id: anchorId,
      workspace: workspaceId,
      archivedAt: null,
      trashedAt: null,
    },
    { fields: ['position'] },
  );
  if (!anchor) {
    throw new BadRequestException(
      'Move anchor is unavailable in this workspace',
    );
  }
  const before = beforeId != null;
  const neighbor = await issueRepository.findOne(
    {
      workspace: workspaceId,
      position: before ? { $lt: anchor.position } : { $gt: anchor.position },
    },
    {
      fields: ['position'],
      orderBy: { position: before ? 'desc' : 'asc' },
    },
  );
  if (neighbor?.id !== issue.id) {
    const [position] = generatePositions(
      before ? neighbor?.position : anchor.position,
      before ? anchor.position : neighbor?.position,
    );
    issue.position = position;
    issue.lastModifiedAt = new Date();
    issue.lastModifiedBy = getAuditActor();
  }
  return issue;
}
