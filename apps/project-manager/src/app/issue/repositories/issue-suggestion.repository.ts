import type { FilterQuery } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { EntityRepository, Repository } from '@nest-boot/database';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { Project } from '@/app/project/entities/project.entity.js';

import type { IssueUpdateInput } from '../dtos/issue-update.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueSuggestion } from '../entities/issue-suggestion.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueSuggestionStatus } from '../enums/issue-suggestion-status.enum.js';
import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';

@Repository(IssueSuggestion)
export class IssueSuggestionRepository extends EntityRepository<IssueSuggestion> {
  async member(id: string) {
    return await this.em
      .getReference(WorkspaceMember, id, { wrapped: true })
      .load({ dataloader: true });
  }

  async project(id: string) {
    return await this.em
      .getReference(Project, id, { wrapped: true })
      .load({ dataloader: true });
  }

  async label(id: string) {
    return await this.em
      .getReference(IssueLabel, id, { wrapped: true })
      .load({ dataloader: true });
  }

  async issue(id: string) {
    return await this.em
      .getReference(Issue, id, { wrapped: true })
      .load({ dataloader: true });
  }

  transition(
    row: IssueSuggestion,
    status: Exclude<IssueSuggestionStatus, IssueSuggestionStatus.ACTIVE>,
    feedback?: string | null,
  ) {
    const now = new Date();
    this.assign(row, {
      status,
      statusChangedAt: now,
      lastModifiedAt: now,
      lastModifiedBy: getAuditActor(),
      dismissalReason: feedback?.trim() ? feedback.trim() : null,
    });
  }

  async invalidateFields(
    workspace: string,
    issue: string,
    input: IssueUpdateInput,
  ) {
    const changes: FilterQuery<IssueSuggestion>[] = [];
    if (input.assigneeId) {
      changes.push({ type: IssueSuggestionType.ASSIGNEE });
    }
    if (input.projectId) {
      changes.push({ type: IssueSuggestionType.PROJECT });
    }
    if (input.labelIdsToAdd?.length) {
      changes.push({ suggestedLabel: { $in: input.labelIdsToAdd } });
    }
    if (changes.length) {
      await this.invalidate(workspace, { issue, $or: changes });
    }
  }

  async invalidateRelation(
    workspace: string,
    source: string,
    target: string,
    type: IssueRelationType,
  ) {
    const duplicate = type === IssueRelationType.DUPLICATE;
    await this.invalidate(workspace, {
      $or: [
        duplicate
          ? { issue: source }
          : {
              issue: source,
              suggestedIssue: target,
              type: IssueSuggestionType.RELATED_ISSUE,
            },
        {
          issue: target,
          suggestedIssue: source,
          ...(!duplicate && { type: IssueSuggestionType.RELATED_ISSUE }),
        },
      ],
    });
  }

  private async invalidate(
    workspace: string,
    where: FilterQuery<IssueSuggestion>,
  ) {
    const active = await this.find({
      workspace,
      status: IssueSuggestionStatus.ACTIVE,
      $and: [where],
    });
    for (const row of active) {
      this.transition(row, IssueSuggestionStatus.STALE);
    }
  }
}
