import { EntityManager, LoadStrategy, LockMode } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import type { IssueTriageInput } from '../dtos/issue-triage.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueTriageAction } from '../enums/issue-triage-action.enum.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';
import { IssueRelationService } from './issue-relation.service.js';
import { IssueWorkflowService } from './issue-workflow.service.js';

@Injectable()
export class IssueTriageService {
  constructor(
    private readonly issueWorkflowService: IssueWorkflowService,
    private readonly em: EntityManager,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly issueRepository: IssueRepository,
    private readonly issueStatusService: IssueStatusService,
    private readonly issueRelationService: IssueRelationService,
  ) {}

  @PreAuthorize('update', Issue)
  async triage(
    workspace: Workspace | null,
    id: string,
    { action, until, relatedIssueId, priority }: IssueTriageInput,
  ): Promise<Issue> {
    const current = requireWorkspace(workspace);
    if (priority !== undefined && action !== IssueTriageAction.ACCEPT) {
      throw new BadRequestException('Only acceptance can set a priority');
    }
    if ((action === IssueTriageAction.SNOOZE) !== (until != null)) {
      throw new BadRequestException('Provide a deadline only when snoozing');
    }
    if (action === IssueTriageAction.DUPLICATE) {
      if (!relatedIssueId) {
        throw new BadRequestException('Select the original issue');
      }
      // Let the relation workflow lock both endpoints in its usual order.
      const relation = await this.issueRelationService.createIssueRelation(
        current,
        { issueId: id, relatedIssueId, type: IssueRelationType.DUPLICATE },
        { requireTriage: true },
      );
      return relation.issue.getEntity();
    }
    if (relatedIssueId != null) {
      throw new BadRequestException(
        'Only duplicates can specify an original issue',
      );
    }
    return await this.em.transactional(
      async () => {
        await this.cycleAssignmentService.lockSchedule(current.id);
        const issue = await this.issueRepository.findOne(
          { id, workspace: current.id },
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
        if (
          issue.archivedAt ||
          issue.trashedAt ||
          issue.status.getEntity().type !== IssueStatusType.TRIAGE
        ) {
          throw new ConflictException('This issue is no longer in triage');
        }

        const settings = await this.issueWorkflowService.requireTriage(
          current.id,
        );
        if (action === IssueTriageAction.ACCEPT) {
          if (
            settings.triageRequirePriority &&
            (priority ?? issue.priority) == null
          ) {
            throw new BadRequestException(
              'Choose a priority before accepting this issue',
            );
          }
          if (priority !== undefined) {
            issue.priority = priority;
          }
        }
        const now = new Date();
        if (until && until <= now) {
          throw new BadRequestException('Snooze until a future time');
        }
        if (
          action === IssueTriageAction.ACCEPT ||
          action === IssueTriageAction.DECLINE
        ) {
          const status = await this.issueStatusService.requireFirst(
            current.id,
            action === IssueTriageAction.ACCEPT
              ? IssueStatusType.BACKLOG
              : IssueStatusType.CANCELED,
          );
          this.issueRepository.assign(issue, {
            cycle: await this.cycleAssignmentService.resolve(
              current,
              status.type,
              undefined,
              issue,
            ),
            status,
            ...resolveIssueLifecycleTimestamps(status.type, issue, now),
          });
        }
        issue.triageSnoozedUntil = until ?? null;
        issue.lastModifiedAt = now;
        issue.lastModifiedBy = getAuditActor();
        return issue;
      },
      { clear: true },
    );
  }
}
