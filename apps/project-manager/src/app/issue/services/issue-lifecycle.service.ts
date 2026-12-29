import { EntityManager, LoadStrategy, LockMode, ref } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { t } from '@nest-boot/i18n';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { trashCutoff } from '@/app/common/utils/trash-cutoff.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { Issue } from '../entities/issue.entity.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';

@Injectable()
export class IssueLifecycleService {
  constructor(
    private readonly em: EntityManager,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly issueRepository: IssueRepository,
    private readonly issueStatusService: IssueStatusService,
  ) {}

  @PreAuthorize('update', Issue)
  async archiveIssue(workspace: Workspace | null, id: string): Promise<Issue> {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const issue = await this.findLockedIssue(current.id, id);
      authorize('update', issue);
      if (issue.trashedAt) {
        throw new ConflictException('Restore this issue before archiving it');
      }
      if (!issue.archivedAt) {
        const actor = getAuditActor();
        const now = new Date();
        await this.cascade(current, issue, 'archive', now);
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
      await this.cycleAssignmentService.lockSchedule(current.id);
      const issue = await this.findLockedIssue(current.id, id);
      authorize('update', issue);
      if (issue.trashedAt && issue.trashedAt <= trashCutoff()) {
        throw new ConflictException('The issue recovery period has expired');
      }
      if (issue.archivedAt || issue.trashedAt) {
        await this.cascade(current, issue, 'restore', new Date());
        issue.trashSourceId = null;
        await this.restoreAssignments(current, issue);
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
      authorize('manage', Issue);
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
        authorize('delete', issue);
        const actor = getAuditActor();
        const now = new Date();
        await this.cascade(current, issue, 'trash', now);
        issue.trashedAt = now;
        issue.trashedBy = actor;
        issue.lastModifiedAt = now;
        issue.lastModifiedBy = actor;
      }
      return issue.id;
    });
  }

  // Project lifecycle mutations already hold the project's write lock.
  async changeProjectIssues(
    workspace: Workspace,
    project: string,
    action: 'archive' | 'trash' | 'restore',
  ) {
    if (action === 'restore') {
      await this.cycleAssignmentService.lockSchedule(workspace.id);
    }
    const issues = await this.issueRepository.find(
      {
        workspace: workspace.id,
        project,
        ...(action === 'restore'
          ? { archivedAt: { $ne: null }, trashedAt: null }
          : { archivedAt: null, trashedAt: null }),
      },
      {
        populate: action === 'restore' ? ['status', 'parent'] : ['status'],
        strategy: LoadStrategy.SELECT_IN,
        orderBy: { id: 'asc' },
        lockMode: LockMode.PESSIMISTIC_WRITE,
      },
    );
    const now = new Date();
    // A parent in the same restore set must not block its children, regardless
    // of UUID ordering. Only an inactive ancestor outside the set blocks them.
    const restoring = new Set(issues.map((issue) => issue.id));
    for (const issue of issues) {
      if (action === 'restore') {
        let parent = issue.parent?.getEntity();
        while (parent && restoring.has(parent.id)) {
          parent = parent.parent?.getEntity();
        }
        if (parent?.archivedAt || parent?.trashedAt) {
          continue;
        }
      }
      authorize('update', issue);
      if (
        action === 'archive' &&
        ![
          IssueStatusType.COMPLETED,
          IssueStatusType.CANCELED,
          IssueStatusType.DUPLICATE,
        ].includes(issue.status.getEntity().type)
      ) {
        throw new ConflictException(t('project:open_issues'));
      }
      await this.changeVisibility(
        workspace,
        issue,
        project,
        action === 'restore' ? 'restore' : 'archive',
        now,
      );
    }
  }

  private async cascade(
    workspace: Workspace,
    root: Issue,
    action: 'archive' | 'trash' | 'restore',
    now: Date,
  ) {
    // Lock each generation before following its children. Parent assignments
    // take shared locks, so a concurrent insert cannot slip past the traversal.
    let parents = [root.id];
    while (parents.length) {
      const children = await this.issueRepository.find(
        { workspace: workspace.id, parent: { $in: parents } },
        {
          populate: action === 'restore' ? ['status', 'project'] : ['status'],
          strategy: LoadStrategy.SELECT_IN,
          orderBy: { id: 'asc' },
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      parents = children.map((child) => child.id);
      for (const child of children) {
        if (action === 'archive' && (child.archivedAt || child.trashedAt)) {
          continue;
        }
        if (action === 'trash' && child.trashedAt) {
          continue;
        }
        if (action === 'restore') {
          if (child.trashedAt && child.trashSourceId !== root.id) {
            continue;
          }
          const project = child.project?.getEntity();
          if (project?.archivedAt || project?.trashedAt) {
            if (child.trashSourceId !== root.id) {
              continue;
            }
          } else if (!child.archivedAt && !child.trashedAt) {
            continue;
          }
        }
        authorize(action === 'trash' ? 'delete' : 'update', child);
        await this.changeVisibility(workspace, child, root.id, action, now);
      }
    }
  }

  private async changeVisibility(
    workspace: Workspace,
    issue: Issue,
    source: string,
    action: 'archive' | 'trash' | 'restore',
    now: Date,
  ) {
    const actor = getAuditActor();
    if (action === 'archive') {
      issue.archivedAt = now;
      issue.archivedBy = actor;
    } else if (action === 'trash') {
      issue.trashedAt = now;
      issue.trashedBy = actor;
      issue.trashSourceId = source;
    } else {
      if (issue.trashSourceId === source) {
        if (issue.trashedAt && issue.trashedAt <= trashCutoff()) {
          throw new ConflictException('The issue recovery period has expired');
        }
        issue.trashedAt = null;
        issue.trashedBy = null;
        issue.trashSourceId = null;
      }
      const project =
        issue.project?.id === source ? null : issue.project?.getEntity();
      if (!project?.archivedAt && !project?.trashedAt) {
        issue.archivedAt = null;
        issue.archivedBy = null;
      }
      if (!issue.archivedAt && !issue.trashedAt) {
        await this.restoreAssignments(workspace, issue);
      }
    }
    issue.lastModifiedAt = now;
    issue.lastModifiedBy = actor;
  }

  private async restoreAssignments(workspace: Workspace, issue: Issue) {
    const status = issue.status.getEntity();
    if (status.archivedAt) {
      issue.status = ref(
        await this.issueStatusService.requireFirst(workspace.id, status.type),
      );
    }
    issue.cycle = await this.cycleAssignmentService.resolve(
      workspace,
      status.type,
      undefined,
      issue,
    );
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
