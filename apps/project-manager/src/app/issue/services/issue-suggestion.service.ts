import { EntityManager, type FilterQuery } from '@mikro-orm/core';
import {
  authorize,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { LabelGroupType } from '@/app/common/enums/label-group-type.enum.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { Project } from '@/app/project/entities/project.entity.js';

import { IssueSuggestionConnection } from '../dtos/issue-suggestion.connection.js';
import type { IssueSuggestionConnectionArgs } from '../dtos/issue-suggestion-connection.args.js';
import type { IssueUpdateInput } from '../dtos/issue-update.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueSuggestion } from '../entities/issue-suggestion.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueSuggestionMode } from '../enums/issue-suggestion-mode.enum.js';
import { IssueSuggestionStatus } from '../enums/issue-suggestion-status.enum.js';
import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { IssueSuggestionRepository } from '../repositories/issue-suggestion.repository.js';
import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import type { SuggestionCandidate } from '../schemas/issue-suggestion.schema.js';
import { selectIssueSuggestions } from '../utils/select-issue-suggestions.util.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';
import { IssueService } from './issue.service.js';
import { IssueRelationService } from './issue-relation.service.js';
import { IssueSuggestionReasonService } from './issue-suggestion-reason.service.js';

/**
 * @returns Actions whose targets the caller may read.
 */
function visibleTypes() {
  const types = [
    IssueSuggestionType.RELATED_ISSUE,
    IssueSuggestionType.SIMILAR_ISSUE,
  ];
  if (can('read', WorkspaceMember)) {
    types.push(IssueSuggestionType.ASSIGNEE);
  }
  if (can('read', Project)) {
    types.push(IssueSuggestionType.PROJECT);
  }
  if (can('read', IssueLabel)) {
    types.push(IssueSuggestionType.LABEL);
  }
  return types;
}

@Injectable()
export class IssueSuggestionService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
    private readonly issueSuggestionReasonService: IssueSuggestionReasonService,
    private readonly issueSuggestionRepository: IssueSuggestionRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
    private readonly issueRelationRepository: IssueRelationRepository,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly issueLabelService: IssueLabelService,
    private readonly issueService: IssueService,
    private readonly issueRelationService: IssueRelationService,
  ) {}

  private async modes(workspace: string) {
    const settings =
      (await this.workspaceSettingsRepository.findOne({ workspace })) ??
      this.workspaceSettingsRepository.createDefault(workspace);
    const modes: Record<IssueSuggestionType, IssueSuggestionMode> = {
      ASSIGNEE: settings.triageIntelligenceAssigneeMode,
      PROJECT: settings.triageIntelligenceProjectMode,
      LABEL: settings.triageIntelligenceLabelMode,
      RELATED_ISSUE: settings.triageIntelligenceRelatedIssueMode,
      SIMILAR_ISSUE: settings.triageIntelligenceSimilarIssueMode,
    };
    const enabledTypes = visibleTypes().filter(
      (type) => modes[type] !== IssueSuggestionMode.DISABLED,
    );
    const autoApplyTypes = enabledTypes.filter(
      (type) => modes[type] === IssueSuggestionMode.AUTO_APPLY,
    );
    return { enabledTypes, autoApplyTypes };
  }

  @PreAuthorize('read', Issue)
  async list(
    workspace: Workspace | null,
    issue: Issue,
    { status, ...args }: IssueSuggestionConnectionArgs,
  ) {
    const current = requireWorkspace(workspace, issue);
    authorize('read', issue);
    const modes = await this.modes(current.id);
    const where: FilterQuery<IssueSuggestion> = {
      workspace: current.id,
      issue: issue.id,
      status,
      type: { $in: visibleTypes() },
    };
    if (issue.archivedAt || issue.trashedAt) {
      where.id = { $in: [] };
    } else if (status === IssueSuggestionStatus.ACTIVE) {
      where.type = { $in: modes.enabledTypes };
      where.$or = this.eligibleTargets(current);
    }
    const connection = await IssueSuggestionConnection.find(
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'score',
          direction: OrderDirection.DESC,
        },
      },
      { where },
    );
    return Object.assign(connection, modes);
  }

  private async active(workspace: Workspace, issue: Issue) {
    return await this.issueSuggestionRepository.find({
      workspace: workspace.id,
      issue: issue.id,
      status: IssueSuggestionStatus.ACTIVE,
      type: { $in: visibleTypes() },
      $or: this.eligibleTargets(workspace),
    });
  }

  private eligibleTargets(
    workspace: Workspace,
  ): FilterQuery<IssueSuggestion>[] {
    return [
      {
        suggestedLabel: {
          workspace: workspace.id,
          isGroup: false,
          retiredAt: null,
        },
      },
      {
        suggestedAssignee: {
          workspace: workspace.id,
          status: WorkspaceMemberStatus.ACTIVE,
          type: WorkspaceMemberType.USER,
        },
      },
      {
        suggestedProject: {
          workspace: workspace.id,
          archivedAt: null,
          trashedAt: null,
        },
      },
      {
        suggestedIssue: {
          workspace: workspace.id,
          archivedAt: null,
          trashedAt: null,
          status: { type: { $ne: IssueStatusType.DUPLICATE } },
        },
      },
    ];
  }

  @PreAuthorize('update', Issue)
  async prepare(workspace: Workspace, id: string) {
    const issue = await this.issueService.getIssue(workspace, id);
    this.assertReviewable(issue);
    const { enabledTypes, revision } = await this.review(workspace, issue);
    if (!enabledTypes.length) {
      throw new BadRequestException('No suggestion types enabled');
    }
    return { enabledTypes, revision };
  }

  private async review(workspace: Workspace, issue: Issue) {
    const modes = await this.modes(workspace.id);
    const previous = await this.active(workspace, issue);
    const revision = JSON.stringify([
      issue.updatedAt,
      previous.map((row) => row.id).sort(),
      modes,
    ]);
    return { ...modes, previous, revision };
  }

  private assertReviewable(issue: Issue) {
    authorize('read', issue);
    authorize('update', issue);
    if (
      issue.archivedAt ||
      issue.trashedAt ||
      issue.status.getEntity().type === IssueStatusType.DUPLICATE
    ) {
      throw new ConflictException('This issue is no longer open for review');
    }
  }

  private async lock(workspace: Workspace, id: string) {
    await this.cycleAssignmentService.lockSchedule(workspace.id);
    await this.issueSequenceRepository.lockWorkspace(workspace.id);
    const issue = await this.issueService.requireWritableIssue(
      workspace.id,
      id,
    );
    await issue.status.loadOrFail();
    this.assertReviewable(issue);
    return issue;
  }

  @PreAuthorize('update', Issue)
  async publish(
    workspace: Workspace,
    id: string,
    expected: string,
    candidates: SuggestionCandidate[],
  ) {
    return await this.em.transactional(
      async (em) => {
        const issue = await this.lock(workspace, id);
        const { previous, revision, enabledTypes, autoApplyTypes } =
          await this.review(workspace, issue);
        if (revision !== expected) {
          throw new ConflictException('Review changed during analysis');
        }
        const labels = new Set<string>();
        const occupiedGroups = new Set<string>();
        if (enabledTypes.includes(IssueSuggestionType.LABEL)) {
          await this.issueLabelService.lockForSuggestions(workspace);
          for (const label of await issue.labels.loadItems()) {
            labels.add(label.id);
            if (label.parent) {
              occupiedGroups.add(label.parent.id);
            }
          }
        }
        const related = new Set(
          (
            await this.issueRelationRepository.find({
              workspace: workspace.id,
              type: IssueRelationType.RELATED,
              $or: [{ issue: id }, { relatedIssue: id }],
            })
          ).map((link) =>
            link.issue.id === id ? link.relatedIssue.id : link.issue.id,
          ),
        );
        const seen = new Set<string>();
        const autoApplied: IssueSuggestion[] = [];
        for (const row of previous) {
          this.issueSuggestionRepository.transition(
            row,
            IssueSuggestionStatus.STALE,
          );
        }
        await em.flush();
        const selected = selectIssueSuggestions(
          issue.id,
          candidates,
          enabledTypes,
          autoApplyTypes,
        );
        for (const candidate of selected) {
          const target = await this.resolveTarget(
            workspace.id,
            issue,
            candidate,
            labels,
            related,
          );
          if (!target) {
            continue;
          }
          const auto = autoApplyTypes.includes(candidate.type);
          // Candidates are ranked. Never replace a user's selection during auto-apply.
          if (auto && target.fields.suggestedLabel?.parent) {
            const group =
              await target.fields.suggestedLabel.parent.loadOrFail();
            if (group.groupType === LabelGroupType.SINGLE_SELECT) {
              if (occupiedGroups.has(group.id)) {
                continue;
              }
              occupiedGroups.add(group.id);
            }
          }
          const single =
            candidate.type === IssueSuggestionType.ASSIGNEE ||
            candidate.type === IssueSuggestionType.PROJECT;
          const key =
            auto && single ? candidate.type : candidate.type + target.id;
          if (seen.has(key)) {
            continue;
          }
          seen.add(key);
          const reasons =
            await this.issueSuggestionReasonService.resolveReasons(
              workspace.id,
              candidate.reasons,
            );
          if (reasons.length !== candidate.reasons.length) {
            throw new BadRequestException('Invalid suggestion evidence');
          }
          const row = this.issueSuggestionRepository.create({
            autoApplied: auto,
            status: auto
              ? IssueSuggestionStatus.ACCEPTED
              : IssueSuggestionStatus.ACTIVE,
            workspace: workspace.id,
            issue,
            createdBy: getAuditActor(),
            type: candidate.type,
            score: candidate.score,
            reasons: candidate.reasons,
            ...target.fields,
          });
          em.persist(row);
          if (auto) {
            autoApplied.push(row);
          }
        }
        await this.apply(workspace, issue, autoApplied);
        // Resolve the project on the locked instance before its transaction ends.
        await issue.project?.loadOrFail();
        return { issue, autoApplied };
      },
      { clear: true },
    );
  }

  private async resolveTarget(
    workspace: string,
    issue: Issue,
    candidate: SuggestionCandidate,
    labels: Set<string>,
    related: Set<string>,
  ) {
    switch (candidate.type) {
      case IssueSuggestionType.ASSIGNEE: {
        if (issue.assignee) {
          return null;
        }
        const member = await this.issueService.findAssignee(
          workspace,
          candidate.assigneeId,
        );
        if (member && can('read', member)) {
          return { id: member.id, fields: { suggestedAssignee: member } };
        }
        break;
      }
      case IssueSuggestionType.PROJECT: {
        if (issue.project) {
          return null;
        }
        const project = await this.issueSuggestionRepository.project(
          candidate.projectId,
        );
        if (
          project &&
          project.workspace.id === workspace &&
          !project.archivedAt &&
          !project.trashedAt &&
          can('read', project)
        ) {
          return { id: project.id, fields: { suggestedProject: project } };
        }
        break;
      }
      case IssueSuggestionType.LABEL: {
        if (labels.has(candidate.labelId)) {
          return null;
        }
        const label = await this.issueSuggestionRepository.label(
          candidate.labelId,
        );
        if (label && label.workspace.id === workspace && can('read', label)) {
          if (label.isGroup || label.retiredAt) {
            return null;
          }
          return { id: label.id, fields: { suggestedLabel: label } };
        }
        break;
      }
      case IssueSuggestionType.RELATED_ISSUE:
      case IssueSuggestionType.SIMILAR_ISSUE: {
        const id = candidate.suggestedIssueId;
        if (
          candidate.type === IssueSuggestionType.RELATED_ISSUE &&
          related.has(id.toLowerCase())
        ) {
          return null;
        }
        const other = await this.issueSuggestionRepository.issue(id);
        if (
          other &&
          other.workspace.id === workspace &&
          !other.archivedAt &&
          !other.trashedAt &&
          (await other.status.loadOrFail()).type !==
            IssueStatusType.DUPLICATE &&
          can('read', other) &&
          can('update', other)
        ) {
          return { id: other.id, fields: { suggestedIssue: other } };
        }
        break;
      }
    }
    throw new BadRequestException('Invalid suggestion target');
  }

  @PreAuthorize('update', Issue)
  async decide(
    workspace: Workspace | null,
    id: string,
    status: IssueSuggestionStatus.ACCEPTED | IssueSuggestionStatus.DISMISSED,
    reason?: string | null,
  ) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(
      async (em) => {
        const found = await this.issueSuggestionRepository.findOne({
          workspace: current.id,
          id,
          type: { $in: visibleTypes() },
        });
        if (!found) {
          throw new NotFoundException('Suggestion not found');
        }
        const issue = await this.lock(current, found.issue.id);
        const row = (await this.active(current, issue)).find(
          (item) => item.id === id,
        );
        if (
          !row ||
          !(await this.modes(current.id)).enabledTypes.includes(row.type)
        ) {
          throw new ConflictException('Suggestion is no longer active');
        }
        this.issueSuggestionRepository.transition(row, status, reason);
        row.reviewedBy = getAuditActor();
        if (status === IssueSuggestionStatus.ACCEPTED) {
          await em.flush();
          await this.apply(current, issue, [row]);
        }
        return row;
      },
      { clear: true },
    );
  }

  private async apply(
    workspace: Workspace,
    issue: Issue,
    rows: IssueSuggestion[],
  ) {
    const changes: IssueUpdateInput = {};
    for (const row of rows) {
      if (row.suggestedIssue) {
        await this.issueRelationService.createIssueRelation(workspace, {
          issueId: issue.id,
          relatedIssueId: row.suggestedIssue.id,
          type:
            row.type === IssueSuggestionType.SIMILAR_ISSUE
              ? IssueRelationType.DUPLICATE
              : IssueRelationType.RELATED,
        });
      } else if (row.suggestedLabel) {
        (changes.labelIdsToAdd ??= []).push(row.suggestedLabel.id);
      } else if (row.suggestedAssignee && !issue.assignee) {
        changes.assigneeId = row.suggestedAssignee.id;
      } else if (row.suggestedProject && !issue.project) {
        changes.projectId = row.suggestedProject.id;
      } else {
        throw new ConflictException('The issue already has a selection');
      }
    }
    if (Object.keys(changes).length) {
      await this.issueService.updateIssue(workspace, issue.id, changes);
    }
  }
}
