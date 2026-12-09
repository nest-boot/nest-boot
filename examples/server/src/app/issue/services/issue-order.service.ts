import { EntityManager, LoadStrategy, LockMode } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { generatePositions } from '@nest-boot/database';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';

import type { MoveIssueInput } from '../dtos/move-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { generateInitialIssuePosition } from '../utils/generate-initial-issue-position.util.js';

@Injectable()
export class IssueOrderService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
  ) {}

  /**
   * Allocates the leading global `position` for a newly created issue in a workspace.
   * @param workspaceId - The current workspace ID.
   * @returns Canonical Base-94 position placed before existing issues.
   */
  async allocateInitialPosition(workspaceId: string): Promise<string> {
    const first = await this.issueRepository.findOne(
      { workspace: workspaceId },
      { fields: ['position'], orderBy: { position: 'asc' } },
    );
    return generateInitialIssuePosition(first?.position);
  }

  /**
   * Allocates the trailing `subIssuePosition` under a parent issue.
   * @param workspaceId - The current workspace ID.
   * @param parentId - The parent issue ID.
   * @returns Canonical Base-94 position placed after existing sibling sub-issues.
   */
  async allocateNextSubIssuePosition(
    workspaceId: string,
    parentId: string,
  ): Promise<string> {
    const lastSibling = await this.issueRepository.findOne(
      {
        workspace: workspaceId,
        parent: { id: parentId, workspace: workspaceId },
        subIssuePosition: { $ne: null },
      },
      {
        fields: ['subIssuePosition'],
        orderBy: { subIssuePosition: 'desc' },
      },
    );
    const [subIssuePosition] = generatePositions(
      lastSibling?.subIssuePosition ?? undefined,
      undefined,
    );
    return subIssuePosition;
  }

  @PreAuthorize('update', Issue)
  async moveIssue(
    workspace: Workspace | null,
    id: string,
    input: MoveIssueInput,
  ): Promise<Issue> {
    const { id: workspaceId } = requireWorkspace(workspace);
    const { anchorId, before } = this.parseMoveAnchor(
      id,
      input,
      'Provide one other issue as a move anchor',
    );

    return await retryOnDeadlock(() =>
      this.em.transactional(async () => {
        const issue = await this.lockActiveIssueForMove(workspaceId, id);
        const anchor = await this.issueRepository.findOne(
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
        const neighbor = await this.issueRepository.findOne(
          {
            workspace: workspaceId,
            position: before
              ? { $lt: anchor.position }
              : { $gt: anchor.position },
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
      }),
    );
  }

  @PreAuthorize('update', Issue)
  async moveSubIssue(
    workspace: Workspace | null,
    id: string,
    input: MoveIssueInput,
  ): Promise<Issue> {
    const { id: workspaceId } = requireWorkspace(workspace);
    const { anchorId, before } = this.parseMoveAnchor(
      id,
      input,
      'Provide one sibling sub-issue as a move anchor',
    );

    return await retryOnDeadlock(() =>
      this.em.transactional(async () => {
        const issue = await this.lockActiveIssueForMove(workspaceId, id);
        const parentId = issue.parent?.id ?? null;
        if (!parentId || issue.subIssuePosition == null) {
          throw new BadRequestException('Issue is not a sub-issue');
        }
        const anchor = await this.issueRepository.findOne(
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
        const neighbor = await this.issueRepository.findOne(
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
      }),
    );
  }

  private parseMoveAnchor(
    id: string,
    input: MoveIssueInput,
    errorMessage: string,
  ): { anchorId: string; before: boolean } {
    const anchorId = input.beforeId ?? input.afterId;
    if (
      !anchorId ||
      (input.beforeId != null && input.afterId != null) ||
      anchorId === id
    ) {
      throw new BadRequestException(errorMessage);
    }
    return { anchorId, before: input.beforeId != null };
  }

  private async lockActiveIssueForMove(
    workspaceId: string,
    id: string,
  ): Promise<Issue> {
    if (!(await this.issueSequenceRepository.lockWorkspace(workspaceId))) {
      throw new NotFoundException('Issue not found');
    }
    const issue = await this.issueRepository.findOne(
      { id, workspace: workspaceId },
      {
        populate: ['status', 'project'],
        strategy: LoadStrategy.SELECT_IN,
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    if (!issue) {
      throw new NotFoundException('Issue not found');
    }
    authorize('update', issue);
    if (issue.archivedAt || issue.trashedAt) {
      throw new ConflictException('Restore this issue before moving it');
    }
    return issue;
  }
}
