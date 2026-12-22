import { EntityManager, LoadStrategy, LockMode } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { trashCutoff } from '@/app/common/utils/trash-cutoff.util.js';

import { Issue } from '../entities/issue.entity.js';
import { IssueRepository } from '../repositories/issue.repository.js';

@Injectable()
export class IssueLifecycleService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
  ) {}

  @PreAuthorize('update', Issue)
  async archiveIssue(workspace: Workspace | null, id: string): Promise<Issue> {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const issue = await this.findLockedIssue(current.id, id);
      if (issue.trashedAt) {
        throw new ConflictException('Restore this issue before archiving it');
      }
      if (!issue.archivedAt) {
        const actor = getAuditActor();
        const now = new Date();
        issue.archivedAt = now;
        issue.archivedBy = actor;
        issue.lastModifiedAt = now;
        issue.lastModifiedBy = actor;
      }
      return issue;
    });
  }

  @PreAuthorize('update', Issue)
  async unarchiveIssue(
    workspace: Workspace | null,
    id: string,
  ): Promise<Issue> {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const issue = await this.findLockedIssue(current.id, id);
      if (issue.trashedAt && issue.trashedAt <= trashCutoff()) {
        throw new ConflictException('The issue recovery period has expired');
      }
      if (issue.archivedAt || issue.trashedAt) {
        issue.archivedAt = null;
        issue.archivedBy = null;
        issue.trashedAt = null;
        issue.trashedBy = null;
        issue.lastModifiedAt = new Date();
        issue.lastModifiedBy = getAuditActor();
      }
      return issue;
    });
  }

  @PreAuthorize('delete', Issue)
  async deleteIssue(
    workspace: Workspace | null,
    id: string,
    permanentlyDelete: boolean,
  ): Promise<string> {
    const current = requireWorkspace(workspace);
    if (permanentlyDelete) {
      authorize('update', current);
    }
    return await this.em.transactional(async (em) => {
      const issue = await this.findLockedIssue(current.id, id);
      if (permanentlyDelete) {
        await this.issueRepository.detachChildrenFromParents(
          [issue.id],
          current.id,
        );
        em.remove(issue);
      } else if (!issue.trashedAt) {
        const actor = getAuditActor();
        const now = new Date();
        issue.trashedAt = now;
        issue.trashedBy = actor;
        issue.lastModifiedAt = now;
        issue.lastModifiedBy = actor;
      }
      return issue.id;
    });
  }

  async purgeDeletedIssues(): Promise<void> {
    await this.em.transactional(async (em) => {
      const issues = await this.issueRepository.find(
        { trashedAt: { $lte: trashCutoff() } },
        {
          fields: ['id'],
          orderBy: { id: 'asc' },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      if (issues.length === 0) {
        return;
      }
      const ids = issues.map(({ id }) => id);
      await this.issueRepository.detachChildrenFromParents(ids);
      em.remove(issues);
    });
  }

  private async findLockedIssue(
    workspaceId: string,
    id: string,
  ): Promise<Issue> {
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
    return issue;
  }
}
