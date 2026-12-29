import {
  EntityManager,
  LockMode,
  TransactionPropagation,
} from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { IssueRelationConnection } from '../dtos/issue-relation.connection.js';
import type { IssueRelationConnectionArgs } from '../dtos/issue-relation-connection.args.js';
import type { IssueRelationCreateInput } from '../dtos/issue-relation-create.input.js';
import type { IssueRelationUpdateInput } from '../dtos/issue-relation-update.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRelation } from '../entities/issue-relation.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { IssueSuggestionRepository } from '../repositories/issue-suggestion.repository.js';
import { assertValidIssueRelationFilter } from '../utils/assert-valid-issue-relation-filter.util.js';
import { canonicalizeIssueRelation } from '../utils/canonicalize-issue-relation.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';
import { DuplicateEffectsService } from './duplicate-effects.service.js';
import { IssueWorkflowService } from './issue-workflow.service.js';

@Injectable()
export class IssueRelationService {
  constructor(
    private readonly issueWorkflowService: IssueWorkflowService,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueRelationRepository: IssueRelationRepository,
    private readonly issueSuggestionRepository: IssueSuggestionRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
    private readonly issueStatusService: IssueStatusService,
    private readonly duplicateEffectsService: DuplicateEffectsService,
  ) {}

  @PreAuthorize('read', Issue)
  async listIssueRelations(
    workspace: Workspace | null,
    issue: Issue,
    direction: 'outgoing' | 'incoming',
    args: IssueRelationConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    assertValidIssueRelationFilter(args.filter, args.query);
    return await IssueRelationConnection.find(
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'createdAt',
          direction: OrderDirection.ASC,
        },
      },
      {
        where:
          direction === 'outgoing'
            ? {
                workspace: workspaceId,
                issue: { id: issue.id, workspace: workspaceId },
                relatedIssue: { trashedAt: null },
              }
            : {
                workspace: workspaceId,
                relatedIssue: { id: issue.id, workspace: workspaceId },
                issue: { trashedAt: null },
              },
      },
    );
  }

  @PreAuthorize('update', Issue)
  async createIssueRelation(
    workspace: Workspace | null,
    input: IssueRelationCreateInput,
    options?: { requireTriage: boolean },
  ): Promise<IssueRelation> {
    const current = requireWorkspace(workspace);
    if (input.issueId === input.relatedIssueId) {
      throw new BadRequestException('An issue cannot be related to itself');
    }

    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          if (options?.requireTriage) {
            await this.cycleAssignmentService.lockSchedule(current.id);
          }
          await this.requireLockedWorkspace(current.id);
          const { subjectIssue, otherIssue } = await this.loadRelationEndpoints(
            current.id,
            input.issueId,
            input.relatedIssueId,
          );
          if (
            options?.requireTriage &&
            subjectIssue.status.getEntity().type !== IssueStatusType.TRIAGE
          ) {
            throw new ConflictException('This issue is no longer in triage');
          }
          if (options?.requireTriage) {
            await this.issueWorkflowService.requireTriage(current.id);
          }
          const { sourceIssue, targetIssue, canonicalType } =
            canonicalizeIssueRelation(subjectIssue, otherIssue, input.type);

          const existing =
            canonicalType === IssueRelationType.DUPLICATE
              ? await this.issueRelationRepository.findOne({
                  workspace: current.id,
                  type: IssueRelationType.RELATED,
                  issue:
                    sourceIssue.id < targetIssue.id
                      ? sourceIssue.id
                      : targetIssue.id,
                  relatedIssue:
                    sourceIssue.id < targetIssue.id
                      ? targetIssue.id
                      : sourceIssue.id,
                })
              : await this.issueRelationRepository.findOne(
                  {
                    workspace: current.id,
                    type: canonicalType,
                    issue:
                      canonicalType === IssueRelationType.BLOCKS
                        ? targetIssue.id
                        : sourceIssue.id,
                    relatedIssue:
                      canonicalType === IssueRelationType.BLOCKS
                        ? sourceIssue.id
                        : targetIssue.id,
                  },
                  { lockMode: LockMode.PESSIMISTIC_WRITE },
                );
          if (existing && canonicalType === IssueRelationType.RELATED) {
            return existing;
          }
          await this.validateAndApplyRelationEffects(
            current.id,
            sourceIssue,
            targetIssue,
            canonicalType,
            existing?.id,
          );
          const attachmentTransfers =
            canonicalType === IssueRelationType.DUPLICATE
              ? await this.duplicateEffectsService.moveAttachments(
                  sourceIssue,
                  targetIssue,
                )
              : null;
          if (existing) {
            return this.issueRelationRepository.assign(existing, {
              type: canonicalType,
              attachmentTransfers,
              issue: sourceIssue,
              relatedIssue: targetIssue,
              lastModifiedAt: new Date(),
              lastModifiedBy: getAuditActor(),
            });
          }
          const actor = getAuditActor();
          const relation = this.issueRelationRepository.create({
            workspace: current.id,
            attachmentTransfers,
            createdBy: actor,
            lastModifiedAt: new Date(),
            lastModifiedBy: actor,
            type: canonicalType,
            issue: sourceIssue,
            relatedIssue: targetIssue,
          });
          em.persist(relation);
          return relation;
        },
        { clear: true, propagation: TransactionPropagation.REQUIRED },
      ),
    );
  }

  @PreAuthorize('update', Issue)
  async updateIssueRelation(
    workspace: Workspace | null,
    id: string,
    input: IssueRelationUpdateInput,
  ): Promise<IssueRelation> {
    const current = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async () => {
          await this.requireLockedWorkspace(current.id);
          const relation = await this.issueRelationRepository.findOne(
            { id, workspace: current.id },
            {
              populate: ['issue', 'relatedIssue'],
              lockMode: LockMode.PESSIMISTIC_WRITE,
            },
          );
          if (!relation) {
            throw new NotFoundException('Issue relation not found');
          }

          const existingSource = relation.issue.getEntity();
          const existingTarget = relation.relatedIssue.getEntity();
          const nextIssueId = input.issueId ?? existingSource.id;
          const nextRelatedIssueId = input.relatedIssueId ?? existingTarget.id;
          if (nextIssueId === nextRelatedIssueId) {
            throw new BadRequestException(
              'An issue cannot be related to itself',
            );
          }

          const nextType = input.type ?? relation.type;
          const { subjectIssue, otherIssue } = await this.loadRelationEndpoints(
            current.id,
            nextIssueId,
            nextRelatedIssueId,
          );
          const { sourceIssue, targetIssue, canonicalType } =
            canonicalizeIssueRelation(subjectIssue, otherIssue, nextType);

          if (
            sourceIssue.id === existingSource.id &&
            targetIssue.id === existingTarget.id &&
            canonicalType === relation.type
          ) {
            return relation;
          }

          if (relation.type === IssueRelationType.DUPLICATE) {
            await this.duplicateEffectsService.restoreAttachments(relation);
            await this.em.flush();
          }
          await this.validateAndApplyRelationEffects(
            current.id,
            sourceIssue,
            targetIssue,
            canonicalType,
            relation.id,
          );

          if (
            relation.type === IssueRelationType.DUPLICATE &&
            (canonicalType !== IssueRelationType.DUPLICATE ||
              existingSource.id !== sourceIssue.id)
          ) {
            await this.duplicateEffectsService.undo(
              current.id,
              existingSource.id,
            );
          }
          if (canonicalType === IssueRelationType.DUPLICATE) {
            relation.attachmentTransfers =
              await this.duplicateEffectsService.moveAttachments(
                sourceIssue,
                targetIssue,
              );
          }
          this.issueRelationRepository.assign(relation, {
            type: canonicalType,
            issue: sourceIssue,
            relatedIssue: targetIssue,
            lastModifiedAt: new Date(),
            lastModifiedBy: getAuditActor(),
          });
          return relation;
        },
        { clear: true },
      ),
    );
  }

  @PreAuthorize('update', Issue)
  async deleteIssueRelation(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async (em) => {
      await this.requireLockedWorkspace(current.id);
      const relation = await this.issueRelationRepository.findOne(
        { id, workspace: current.id },
        {
          populate: ['issue', 'relatedIssue'],
          lockMode: LockMode.PESSIMISTIC_WRITE,
        },
      );
      if (!relation) {
        throw new NotFoundException('Issue relation not found');
      }
      const source = relation.issue.getEntity();
      const target = relation.relatedIssue.getEntity();
      const sourceInactive = !!(source.archivedAt ?? source.trashedAt);
      const targetInactive = !!(target.archivedAt ?? target.trashedAt);
      if (sourceInactive && targetInactive) {
        throw new ConflictException('Restore this issue before editing it');
      }
      authorize('update', sourceInactive ? target : source);
      if (relation.type === IssueRelationType.DUPLICATE) {
        await this.duplicateEffectsService.restoreAttachments(relation);
        await this.duplicateEffectsService.undo(current.id, source.id);
      }
      em.remove(relation);
      return relation.id;
    });
  }

  private async requireLockedWorkspace(workspaceId: string): Promise<void> {
    if (!(await this.issueSequenceRepository.lockWorkspace(workspaceId))) {
      throw new NotFoundException('Issue not found');
    }
  }

  private async loadRelationEndpoints(
    workspaceId: string,
    issueId: string,
    relatedIssueId: string,
  ): Promise<{ subjectIssue: Issue; otherIssue: Issue }> {
    const issues = await this.issueRepository.find(
      {
        workspace: workspaceId,
        id: { $in: [issueId, relatedIssueId] },
      },
      {
        populate: ['status', 'project'],
        lockMode: LockMode.PESSIMISTIC_WRITE,
        orderBy: { id: 'asc' },
      },
    );
    const subjectIssue = issues.find((item) => item.id === issueId);
    const otherIssue = issues.find((item) => item.id === relatedIssueId);
    if (!subjectIssue) {
      throw new NotFoundException('Issue not found');
    }
    authorize('update', subjectIssue);
    if (subjectIssue.archivedAt || subjectIssue.trashedAt) {
      throw new ConflictException('Restore this issue before editing it');
    }
    if (!otherIssue || otherIssue.archivedAt || otherIssue.trashedAt) {
      throw new BadRequestException(
        'Related issue is unavailable in this workspace',
      );
    }
    authorize('update', otherIssue);
    return { subjectIssue, otherIssue };
  }

  private async validateAndApplyRelationEffects(
    workspaceId: string,
    sourceIssue: Issue,
    targetIssue: Issue,
    canonicalType: IssueRelationType,
    excludeRelationId?: string,
  ): Promise<void> {
    const duplicate = await this.issueRelationRepository.findOne({
      ...(excludeRelationId && { id: { $ne: excludeRelationId } }),
      workspace: workspaceId,
      issue: { id: sourceIssue.id, workspace: workspaceId },
      relatedIssue: { id: targetIssue.id, workspace: workspaceId },
      type: canonicalType,
    });
    if (duplicate) {
      throw new ConflictException('This issue relation already exists');
    }

    if (canonicalType === IssueRelationType.BLOCKS) {
      if (
        await this.issueRelationRepository.hasDirectedPath({
          workspaceId,
          type: IssueRelationType.BLOCKS,
          startIssueId: targetIssue.id,
          targetIssueId: sourceIssue.id,
          excludeRelationId,
        })
      ) {
        throw new BadRequestException(
          'Blocking issue relations cannot contain cycles',
        );
      }
      return;
    }

    await this.issueSuggestionRepository.invalidateRelation(
      workspaceId,
      sourceIssue.id,
      targetIssue.id,
      canonicalType,
    );
    if (canonicalType === IssueRelationType.DUPLICATE) {
      const existingDuplicate = await this.issueRelationRepository.findOne({
        ...(excludeRelationId && { id: { $ne: excludeRelationId } }),
        workspace: workspaceId,
        issue: { id: sourceIssue.id, workspace: workspaceId },
        type: IssueRelationType.DUPLICATE,
      });
      if (existingDuplicate) {
        throw new ConflictException(
          'This issue is already marked as a duplicate',
        );
      }
      if (
        await this.issueRelationRepository.hasDirectedPath({
          workspaceId,
          type: IssueRelationType.DUPLICATE,
          startIssueId: targetIssue.id,
          targetIssueId: sourceIssue.id,
          excludeRelationId,
        })
      ) {
        throw new BadRequestException(
          'Duplicate issue relations cannot contain cycles',
        );
      }

      if (sourceIssue.status.getEntity().type !== IssueStatusType.DUPLICATE) {
        const targetStatus = await this.issueStatusService.requireFirst(
          workspaceId,
          IssueStatusType.DUPLICATE,
        );
        const now = new Date();
        this.issueRepository.assign(sourceIssue, {
          status: targetStatus,
          triageSnoozedUntil: null,
          ...resolveIssueLifecycleTimestamps(
            targetStatus.type,
            sourceIssue,
            now,
          ),
          lastModifiedAt: now,
          lastModifiedBy: getAuditActor(),
        });
      }
    }
  }
}
