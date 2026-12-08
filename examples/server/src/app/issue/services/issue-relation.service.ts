import { EntityManager, LockMode } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { GraphQLBadUserInputError } from '@nest-boot/graphql';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import type { CreateIssueRelationInput } from '../dtos/create-issue-relation.input.js';
import { IssueRelationConnection } from '../dtos/issue-relation.connection.js';
import type { IssueRelationConnectionArgs } from '../dtos/issue-relation-connection.args.js';
import type { UpdateIssueRelationInput } from '../dtos/update-issue-relation.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRelation } from '../entities/issue-relation.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { assertValidIssueRelationFilter } from '../utils/assert-valid-issue-relation-filter.util.js';
import { canonicalizeIssueRelation } from '../utils/canonicalize-issue-relation.util.js';
import { hasIssueRelationPath } from '../utils/has-issue-relation-path.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';

const ISSUE_RELATION_TYPES = new Set<string>(Object.values(IssueRelationType));
const RELATION_QUERY_FIELDS = new Set<string>(['type']);

@Injectable()
export class IssueRelationService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueRelationRepository: IssueRelationRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
    private readonly cm: ConnectionManager,
    private readonly workflowStateService: WorkflowStateService,
  ) {}

  @PreAuthorize('read', Issue)
  async listIssueRelations(
    workspace: Workspace | null,
    issue: Issue,
    direction: 'outgoing' | 'incoming',
    args: IssueRelationConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    assertValidIssueRelationFilter(args.filter);
    if (args.query) {
      for (const { value, quoted } of extractQueryFieldValues(
        args.query,
        RELATION_QUERY_FIELDS,
      )) {
        if ((quoted || value !== 'null') && !ISSUE_RELATION_TYPES.has(value)) {
          throw new GraphQLBadUserInputError(
            'Invalid issue relation type filter',
          );
        }
      }
    }
    return await this.cm.find(
      IssueRelationConnection,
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
    input: CreateIssueRelationInput,
  ): Promise<IssueRelation> {
    const current = requireWorkspace(workspace);
    if (input.issueId === input.relatedIssueId) {
      throw new BadRequestException('An issue cannot be related to itself');
    }

    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          await this.lockWorkspaceIssueGraph(current.id);
          const { subjectIssue, otherIssue } = await this.loadRelationEndpoints(
            current.id,
            input.issueId,
            input.relatedIssueId,
          );
          const { sourceIssue, targetIssue, canonicalType } =
            canonicalizeIssueRelation(subjectIssue, otherIssue, input.type);

          await this.validateAndApplyRelationEffects(
            em,
            current.id,
            sourceIssue,
            targetIssue,
            canonicalType,
          );

          const actor = getAuditActor();
          const now = new Date();
          const relation = this.issueRelationRepository.create({
            workspace: current.id,
            createdBy: actor,
            lastModifiedAt: now,
            lastModifiedBy: actor,
            type: canonicalType,
            issue: sourceIssue,
            relatedIssue: targetIssue,
          });
          em.persist(relation);
          return relation;
        },
        { clear: true },
      ),
    );
  }

  @PreAuthorize('update', Issue)
  async updateIssueRelation(
    workspace: Workspace | null,
    id: string,
    input: UpdateIssueRelationInput,
  ): Promise<IssueRelation> {
    const current = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          await this.lockWorkspaceIssueGraph(current.id);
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

          await this.validateAndApplyRelationEffects(
            em,
            current.id,
            sourceIssue,
            targetIssue,
            canonicalType,
            relation.id,
          );

          const now = new Date();
          this.issueRelationRepository.assign(relation, {
            type: canonicalType,
            issue: sourceIssue,
            relatedIssue: targetIssue,
            lastModifiedAt: now,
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
      em.remove(relation);
      return relation.id;
    });
  }

  private async lockWorkspaceIssueGraph(workspaceId: string): Promise<void> {
    const sequence = await this.issueSequenceRepository.findOne(
      { workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!sequence) {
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
        populate: ['state', 'project'],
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
    em: EntityManager,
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
        await hasIssueRelationPath(
          em,
          workspaceId,
          IssueRelationType.BLOCKS,
          targetIssue.id,
          sourceIssue.id,
          excludeRelationId,
        )
      ) {
        throw new BadRequestException(
          'Blocking issue relations cannot contain cycles',
        );
      }
      return;
    }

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
        await hasIssueRelationPath(
          em,
          workspaceId,
          IssueRelationType.DUPLICATE,
          targetIssue.id,
          sourceIssue.id,
          excludeRelationId,
        )
      ) {
        throw new BadRequestException(
          'Duplicate issue relations cannot contain cycles',
        );
      }

      const targetState = await this.workflowStateService.findFirstByTypes(
        workspaceId,
        [WorkflowStateType.DUPLICATE, WorkflowStateType.CANCELED],
      );
      const currentStateType = sourceIssue.state.getEntity().type;
      if (
        targetState &&
        currentStateType !== WorkflowStateType.DUPLICATE &&
        (targetState.type === WorkflowStateType.DUPLICATE ||
          currentStateType !== WorkflowStateType.CANCELED)
      ) {
        const now = new Date();
        this.issueRepository.assign(sourceIssue, {
          state: targetState,
          ...resolveIssueLifecycleTimestamps(
            targetState.type,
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
