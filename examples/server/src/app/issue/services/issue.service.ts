import {
  EntityManager,
  type FilterQuery,
  LoadStrategy,
  LockMode,
} from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
import { generatePositions } from '@nest-boot/database';
import { replaceFileReferences } from '@nest-boot/file';
import { GraphQLBadUserInputError } from '@nest-boot/graphql';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import { RequestContext } from '@nest-boot/request-context';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v7 as uuidv7 } from 'uuid';

import { FileMarkdownService } from '@/app/common/services/file-markdown.service.js';
import { assertValidFilterUuids } from '@/app/common/utils/assert-valid-filter-uuids.util.js';
import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';
import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import { trashCutoff } from '@/app/common/utils/trash-cutoff.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import type { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';
import type { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';
import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import type { CreateIssueInput } from '../dtos/create-issue.input.js';
import type { CreateIssueRelationInput } from '../dtos/create-issue-relation.input.js';
import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import { IssueRelationConnection } from '../dtos/issue-relation.connection.js';
import type { IssueRelationConnectionArgs } from '../dtos/issue-relation-connection.args.js';
import type { IssueSubIssueSummary } from '../dtos/issue-sub-issue-summary.object.js';
import type { MoveIssueInput } from '../dtos/move-issue.input.js';
import type { UpdateIssueInput } from '../dtos/update-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRelation } from '../entities/issue-relation.entity.js';
import { CreateIssueRelationType } from '../enums/create-issue-relation-type.enum.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { generateInitialIssuePosition } from '../utils/generate-initial-issue-position.util.js';
import { hasIssueLabelFilter } from '../utils/has-issue-label-filter.util.js';
import { normalizeIssueSearchQuery } from '../utils/normalize-issue-search-query.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';

const ISSUE_RELATION_UUID_PATHS = [
  'state.id',
  'assignee.id',
  'project.id',
  'parent.id',
  'createdBy.id',
] as const;

const ISSUE_QUERY_UUID_FIELDS = [
  'stateId',
  'assigneeId',
  'projectId',
  'parentId',
  'createdById',
  'labelId',
] as const;

const WORKFLOW_STATE_TYPES = new Set<string>(Object.values(WorkflowStateType));
const ISSUE_RELATION_TYPES = new Set<string>(Object.values(IssueRelationType));
const RELATION_QUERY_FIELDS = new Set<string>(['type']);
const SUB_ISSUE_SUMMARY_BATCH = Symbol('issue-sub-issue-summary-batch');
const INT32_FIELDS = ['number', 'priority', 'estimate'] as const;
const QUERY_VALIDATED_FIELDS = new Set<string>(['stateType', ...INT32_FIELDS]);
const MIN_POSTGRES_INT4 = -2_147_483_648;
const MAX_POSTGRES_INT4 = 2_147_483_647;

interface SubIssueSummaryCallbacks {
  resolve: (summary: IssueSubIssueSummary) => void;
  reject: (error: unknown) => void;
}

@Injectable()
export class IssueService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueRelationRepository: IssueRelationRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
    private readonly customFieldService: CustomFieldService,
    private readonly cm: ConnectionManager,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly projectService: ProjectService,
    private readonly workflowStateService: WorkflowStateService,
  ) {}

  @PreAuthorize('read', Issue)
  async listIssues(workspace: Workspace | null, args: IssueConnectionArgs) {
    const prepared = this.prepareIssueArgs(args);
    return await this.findIssuePage(
      this.issuesWhere(workspace, prepared),
      prepared,
    );
  }

  @PreAuthorize('read', Issue)
  async countIssues(workspace: Workspace | null, args: IssueCountArgs) {
    const prepared = this.prepareIssueArgs(args);
    return await this.cm.count(IssueConnection, prepared, {
      where: this.issuesWhere(workspace, prepared),
    });
  }

  private issuesWhere(
    workspace: Workspace | null,
    args: IssueCountArgs,
  ): FilterQuery<Issue> {
    const { id } = requireWorkspace(workspace);
    return {
      $and: [{ workspace: id }, this.issueVisibility(args)],
    };
  }

  @PreAuthorize('read', Issue)
  async listProjectIssues(
    workspace: Workspace | null,
    project: Project,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = this.prepareIssueArgs(args);
    return await this.findIssuePage(
      {
        $and: [
          this.issuesWhere(workspace, prepared),
          { project: { id: project.id, workspace: workspaceId } },
        ],
      },
      prepared,
    );
  }

  @PreAuthorize('read', Issue)
  async listStateIssues(
    workspace: Workspace | null,
    state: WorkflowState,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = this.prepareIssueArgs(args);
    return await this.findIssuePage(
      {
        $and: [
          this.issuesWhere(workspace, prepared),
          { state: { id: state.id, workspace: workspaceId } },
        ],
      },
      prepared,
    );
  }

  @PreAuthorize('read', Issue)
  async listSubIssues(
    workspace: Workspace | null,
    parent: Issue,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = this.prepareIssueArgs(args);
    return await this.findIssuePage(
      {
        $and: [
          this.issuesWhere(workspace, prepared),
          { parent: { id: parent.id, workspace: workspaceId } },
        ],
      },
      {
        ...prepared,
        orderBy: prepared.orderBy ?? {
          field: 'position',
          direction: OrderDirection.ASC,
        },
      },
    );
  }

  @PreAuthorize('read', Issue)
  async getSubIssueSummary(
    workspace: Workspace | null,
    issue: Issue,
  ): Promise<IssueSubIssueSummary> {
    const { id: workspaceId } = requireWorkspace(workspace);
    if (!RequestContext.isActive()) {
      const summaries = await this.fetchSubIssueSummaries(workspaceId, [
        issue.id,
      ]);
      return (
        summaries.get(issue.id) ?? {
          total: 0,
          completed: 0,
          started: 0,
          unstarted: 0,
          canceled: 0,
        }
      );
    }

    let workspaceBatches = RequestContext.get<
      Map<string, Map<string, SubIssueSummaryCallbacks[]>>
    >(SUB_ISSUE_SUMMARY_BATCH);
    if (!workspaceBatches) {
      workspaceBatches = new Map();
      RequestContext.set(SUB_ISSUE_SUMMARY_BATCH, workspaceBatches);
      queueMicrotask(() => {
        const pending = RequestContext.get<
          Map<string, Map<string, SubIssueSummaryCallbacks[]>>
        >(SUB_ISSUE_SUMMARY_BATCH);
        RequestContext.delete(SUB_ISSUE_SUMMARY_BATCH);
        if (!pending) {
          return;
        }
        for (const [targetWorkspaceId, issueRequests] of pending.entries()) {
          void this.flushSubIssueSummaryBatch(targetWorkspaceId, issueRequests);
        }
      });
    }

    let issueRequests = workspaceBatches.get(workspaceId);
    if (!issueRequests) {
      issueRequests = new Map();
      workspaceBatches.set(workspaceId, issueRequests);
    }

    const callbacks = issueRequests.get(issue.id) ?? [];
    issueRequests.set(issue.id, callbacks);

    return await new Promise<IssueSubIssueSummary>((resolve, reject) => {
      callbacks.push({ resolve, reject });
    });
  }

  @PreAuthorize('read', Issue)
  async getDuplicateOfIssue(
    workspace: Workspace | null,
    issue: Issue,
  ): Promise<Issue | null> {
    const { id: workspaceId } = requireWorkspace(workspace);
    const relation = await this.issueRelationRepository.findOne(
      {
        workspace: workspaceId,
        type: IssueRelationType.DUPLICATE_OF,
        issue: { id: issue.id, workspace: workspaceId },
        relatedIssue: { trashedAt: null },
      },
      {
        populate: ['relatedIssue.state', 'relatedIssue.project'],
        strategy: LoadStrategy.SELECT_IN,
      },
    );
    return relation ? relation.relatedIssue.getEntity() : null;
  }

  @PreAuthorize('read', Issue)
  async listIssueRelations(
    workspace: Workspace | null,
    issue: Issue,
    direction: 'outgoing' | 'incoming',
    args: IssueRelationConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    this.assertValidIssueRelationFilter(args.filter);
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

  private prepareIssueArgs<T extends IssueCountArgs>(args: T): T {
    const query = normalizeIssueSearchQuery(args.query);
    if (hasIssueLabelFilter(args.filter, query)) {
      authorize('read', IssueLabel);
    }
    assertValidFilterUuids(
      args.filter,
      ISSUE_RELATION_UUID_PATHS,
      query,
      ISSUE_QUERY_UUID_FIELDS,
    );
    this.assertValidIssueFilterValues(args.filter);
    if (query) {
      this.assertValidIssueQueryClauses(query);
    }
    return { ...args, query };
  }

  private assertValidIssueFilterValues(filter: unknown): void {
    if (!filter || typeof filter !== 'object' || Array.isArray(filter)) {
      return;
    }
    const record = filter as Record<string, unknown>;
    const state = record.state;
    if (
      state &&
      typeof state === 'object' &&
      !Array.isArray(state) &&
      Object.hasOwn(state, 'type')
    ) {
      this.assertFilterOperands(
        (state as Record<string, unknown>).type,
        (value) => {
          if (typeof value !== 'string' || !WORKFLOW_STATE_TYPES.has(value)) {
            throw new GraphQLBadUserInputError(
              'Invalid workflow state type filter',
            );
          }
        },
      );
    }
    for (const field of INT32_FIELDS) {
      if (Object.hasOwn(record, field)) {
        this.assertFilterOperands(record[field], (value) => {
          if (
            typeof value !== 'number' ||
            !Number.isSafeInteger(value) ||
            value < MIN_POSTGRES_INT4 ||
            value > MAX_POSTGRES_INT4
          ) {
            throw new GraphQLBadUserInputError(
              `Integer filter out of range for ${field}`,
            );
          }
        });
      }
    }
    for (const branchKey of ['$and', '$or'] as const) {
      const branches = record[branchKey];
      if (Array.isArray(branches)) {
        for (const branch of branches) {
          this.assertValidIssueFilterValues(branch);
        }
      }
    }
    this.assertValidIssueFilterValues(record.$not);
  }

  private assertFilterOperands(
    leaf: unknown,
    validate: (value: unknown) => void,
  ): void {
    if (leaf == null) {
      return;
    }
    if (typeof leaf !== 'object' || Array.isArray(leaf)) {
      validate(leaf);
      return;
    }
    for (const operand of Object.values(leaf as Record<string, unknown>)) {
      if (Array.isArray(operand)) {
        for (const item of operand) {
          if (item != null) {
            validate(item);
          }
        }
      } else if (operand != null) {
        validate(operand);
      }
    }
  }

  private assertValidIssueQueryClauses(query: string): void {
    const clauses = extractQueryFieldValues(query, QUERY_VALIDATED_FIELDS);
    for (const { field, value, quoted } of clauses) {
      if (field === 'stateType') {
        if ((quoted || value !== 'null') && !WORKFLOW_STATE_TYPES.has(value)) {
          throw new GraphQLBadUserInputError(
            'Invalid workflow state type filter',
          );
        }
        continue;
      }
      if (!quoted && value === 'null') {
        continue;
      }
      const parsed = Number(value);
      if (
        !value.trim() ||
        !Number.isSafeInteger(parsed) ||
        parsed < MIN_POSTGRES_INT4 ||
        parsed > MAX_POSTGRES_INT4
      ) {
        throw new GraphQLBadUserInputError(
          `Integer filter out of range for ${field}`,
        );
      }
    }
  }

  private issueVisibility({
    includeArchived,
    includeTrashed,
  }: IssueCountArgs): FilterQuery<Issue> {
    return trashVisibility(includeTrashed, includeArchived);
  }

  private async findIssuePage(
    where: FilterQuery<Issue>,
    args: IssueConnectionArgs,
  ) {
    return await this.cm.find(IssueConnection, args, {
      where,
      populate: ['state', 'project'],
    });
  }

  @PreAuthorize('read', Issue)
  async getIssue(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.findIssue(current.id, id);
  }

  @PreAuthorize('create', Issue)
  async createIssue(workspace: Workspace | null, input: CreateIssueInput) {
    const { id } = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          const {
            stateId,
            projectId,
            parentId,
            assigneeId,
            description,
            customFields,
            ...fields
          } = input;
          const state = await this.workflowStateService.requireInWorkspace(
            id,
            stateId,
          );
          const project = await this.projectService.requireAssignable(
            id,
            projectId,
          );
          const content =
            description == null
              ? { markdown: description, fileIds: [] }
              : await this.fileMarkdownService.persist(description);
          // Incrementing the sequence also acquires the workspace's issue ordering lock before locking parent/assignee rows.
          const number = await this.nextNumber(em, id);
          const parent = await this.resolveParentIssue(em, id, parentId);
          const assignee = await this.findAssignee(em, id, assigneeId);
          const first = await this.issueRepository.findOne(
            { workspace: id },
            { fields: ['position'], orderBy: { position: 'asc' } },
          );
          const position = generateInitialIssuePosition(first?.position);
          const actor = getAuditActor();
          const now = new Date();
          const lifecycle = resolveIssueLifecycleTimestamps(
            state.type,
            { startedAt: null, completedAt: null, canceledAt: null },
            now,
          );
          const issue = this.issueRepository.create({
            createdBy: actor,
            lastModifiedAt: now,
            lastModifiedBy: actor,
            ...fields,
            estimate: fields.estimate ?? null,
            ...lifecycle,
            description: content.markdown,
            workspace: id,
            state,
            project,
            parent,
            assignee,
            number,
            position,
          });
          await this.customFieldService.applyValueChanges(
            em,
            issue,
            'create',
            customFields ?? [],
          );
          em.persist(issue);
          if (content.fileIds.length) {
            await replaceFileReferences(em, issue, content.fileIds);
          }
          return issue;
        },
        { clear: true },
      ),
    );
  }

  @PreAuthorize('update', Issue)
  async updateIssue(
    workspace: Workspace | null,
    id: string,
    input: UpdateIssueInput,
  ) {
    const current = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          if (input.parentId != null) {
            await this.lockWorkspaceIssueGraph(current.id);
          }
          const issue = await this.findIssue(
            current.id,
            id,
            LockMode.PESSIMISTIC_WRITE,
          );
          authorize('update', issue);
          if (issue.archivedAt || issue.trashedAt) {
            throw new ConflictException('Restore this issue before editing it');
          }
          const {
            stateId,
            projectId,
            parentId,
            assigneeId,
            description,
            customFields,
            ...fields
          } = input;
          const nextState =
            stateId === undefined
              ? issue.state.getEntity()
              : await this.workflowStateService.requireInWorkspace(
                  current.id,
                  stateId,
                );
          const project =
            projectId === undefined || projectId === (issue.project?.id ?? null)
              ? issue.project
              : await this.projectService.requireAssignable(
                  current.id,
                  projectId,
                );
          const parent =
            parentId === undefined || parentId === (issue.parent?.id ?? null)
              ? issue.parent
              : await this.resolveParentIssue(
                  em,
                  current.id,
                  parentId,
                  issue.id,
                );
          const assignee =
            assigneeId === undefined ||
            assigneeId === (issue.assignee?.id ?? null)
              ? issue.assignee
              : await this.findAssignee(em, current.id, assigneeId);
          if (customFields?.length) {
            await this.customFieldService.applyValueChanges(
              em,
              issue,
              'update',
              customFields,
            );
          }
          const content =
            description == null
              ? {
                  markdown: description,
                  fileIds: description === null ? [] : undefined,
                }
              : await this.fileMarkdownService.persist(description);
          const now = new Date();
          const lifecycle = resolveIssueLifecycleTimestamps(
            nextState.type,
            issue,
            now,
          );
          this.issueRepository.assign(
            issue,
            {
              ...fields,
              ...lifecycle,
              description: content.markdown,
              state: nextState,
              project,
              parent,
              assignee,
              lastModifiedAt: now,
              lastModifiedBy: getAuditActor(),
            },
            { ignoreUndefined: true },
          );
          if (
            stateId !== undefined &&
            nextState.type !== WorkflowStateType.DUPLICATE &&
            nextState.type !== WorkflowStateType.CANCELED
          ) {
            await this.issueRelationRepository.nativeDelete({
              workspace: current.id,
              issue: { id: issue.id, workspace: current.id },
              type: IssueRelationType.DUPLICATE_OF,
            });
          }
          if (content.fileIds !== undefined) {
            await replaceFileReferences(em, issue, content.fileIds);
          }
          return issue;
        },
        { clear: true },
      ),
    );
  }

  @PreAuthorize('update', Issue)
  async moveIssue(
    workspace: Workspace | null,
    id: string,
    { beforeId, afterId }: MoveIssueInput,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const anchorId = beforeId ?? afterId;
    if (!anchorId || (beforeId != null && afterId != null) || anchorId === id) {
      throw new BadRequestException('Provide one other issue as a move anchor');
    }
    return await this.em.transactional(async () => {
      const sequence = await this.issueSequenceRepository.findOne(
        { workspace: workspaceId },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!sequence) {
        throw new NotFoundException('Issue not found');
      }
      const issue = await this.findIssue(
        workspaceId,
        id,
        LockMode.PESSIMISTIC_WRITE,
      );
      if (issue.archivedAt || issue.trashedAt) {
        throw new ConflictException('Restore this issue before moving it');
      }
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
      const before = beforeId != null;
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
    });
  }

  @PreAuthorize('update', Issue)
  async archiveIssue(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const issue = await this.findIssue(
        current.id,
        id,
        LockMode.PESSIMISTIC_WRITE,
      );
      if (issue.trashedAt) {
        throw new ConflictException('Restore this issue before archiving it');
      }
      if (!issue.archivedAt) {
        const actor = getAuditActor();
        issue.archivedAt = new Date();
        issue.archivedBy = actor;
        issue.lastModifiedAt = new Date();
        issue.lastModifiedBy = actor;
      }
      return issue;
    });
  }

  @PreAuthorize('update', Issue)
  async unarchiveIssue(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const issue = await this.findIssue(
        current.id,
        id,
        LockMode.PESSIMISTIC_WRITE,
      );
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
          const issues = await this.issueRepository.find(
            {
              workspace: current.id,
              id: { $in: [input.issueId, input.relatedIssueId] },
            },
            {
              populate: ['state', 'project'],
              lockMode: LockMode.PESSIMISTIC_WRITE,
              orderBy: { id: 'asc' },
            },
          );
          const subjectIssue = issues.find((item) => item.id === input.issueId);
          const otherIssue = issues.find(
            (item) => item.id === input.relatedIssueId,
          );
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

          const { sourceIssue, targetIssue, canonicalType } =
            this.canonicalizeIssueRelation(
              subjectIssue,
              otherIssue,
              input.type,
            );

          const duplicate = await this.issueRelationRepository.findOne({
            workspace: current.id,
            issue: { id: sourceIssue.id, workspace: current.id },
            relatedIssue: { id: targetIssue.id, workspace: current.id },
            type: canonicalType,
          });
          if (duplicate) {
            throw new ConflictException('This issue relation already exists');
          }

          if (canonicalType === IssueRelationType.BLOCKS) {
            if (
              await this.hasRelationPath(
                em,
                current.id,
                IssueRelationType.BLOCKS,
                targetIssue.id,
                sourceIssue.id,
              )
            ) {
              throw new BadRequestException(
                'Blocking issue relations cannot contain cycles',
              );
            }
          } else if (canonicalType === IssueRelationType.DUPLICATE_OF) {
            const existingDuplicate =
              await this.issueRelationRepository.findOne({
                workspace: current.id,
                issue: { id: sourceIssue.id, workspace: current.id },
                type: IssueRelationType.DUPLICATE_OF,
              });
            if (existingDuplicate) {
              throw new ConflictException(
                'This issue is already marked as a duplicate',
              );
            }
            if (
              await this.hasRelationPath(
                em,
                current.id,
                IssueRelationType.DUPLICATE_OF,
                targetIssue.id,
                sourceIssue.id,
              )
            ) {
              throw new BadRequestException(
                'Duplicate issue relations cannot contain cycles',
              );
            }

            const targetState =
              await this.workflowStateService.findFirstByTypes(current.id, [
                WorkflowStateType.DUPLICATE,
                WorkflowStateType.CANCELED,
              ]);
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

  @PreAuthorize('delete', Issue)
  async deleteIssue(
    workspace: Workspace | null,
    id: string,
    permanentlyDelete: boolean,
  ) {
    const current = requireWorkspace(workspace);
    if (permanentlyDelete) {
      authorize('update', current);
    }
    return await this.em.transactional(async (em) => {
      const issue = await this.findIssue(
        current.id,
        id,
        LockMode.PESSIMISTIC_WRITE,
      );
      if (permanentlyDelete) {
        // Clear composite self-parent references before removing the parent row.
        await (em as SqlEntityManager).execute(
          'update issue set parent_id = null where workspace_id = ? and parent_id = ?',
          [current.id, issue.id],
          'run',
        );
        em.remove(issue);
      } else if (!issue.trashedAt) {
        const actor = getAuditActor();
        issue.trashedAt = new Date();
        issue.trashedBy = actor;
        issue.lastModifiedAt = new Date();
        issue.lastModifiedBy = actor;
      }
      return issue.id;
    });
  }

  async purgeDeletedIssues(): Promise<void> {
    await this.em.transactional(async (em) => {
      const issues = await this.issueRepository.find(
        { trashedAt: { $lte: trashCutoff() } },
        { fields: ['id'], lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (issues.length === 0) {
        return;
      }
      const ids = issues.map(({ id }) => id);
      await (em as SqlEntityManager).execute(
        'update issue set parent_id = null where parent_id = any(?::uuid[])',
        [`{${ids.join(',')}}`],
        'run',
      );
      await this.issueRepository.nativeDelete({ id: { $in: ids } });
    });
  }

  async requireWritableIssue(workspaceId: string, id: string): Promise<Issue> {
    const issue = await this.issueRepository.findOne(
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!issue) {
      throw new NotFoundException('Issue not found');
    }
    if (issue.archivedAt || issue.trashedAt) {
      throw new ConflictException('Restore this issue before editing it');
    }
    return issue;
  }

  private async nextNumber(em: EntityManager, workspaceId: string) {
    const { last_number } = await (em as SqlEntityManager).execute<{
      last_number: number;
    }>(
      `insert into issue_sequence (id, workspace_id, last_number)
       values (?, ?, 1)
       on conflict (workspace_id) do update
       set last_number = issue_sequence.last_number + 1
       returning last_number`,
      [uuidv7(), workspaceId],
      'get',
    );
    return last_number;
  }

  private async findAssignee(
    em: EntityManager,
    workspaceId: string,
    id?: string | null,
  ) {
    if (id == null) {
      return null;
    }
    const assignee = await em.findOne(
      WorkspaceMember,
      {
        id,
        workspace: workspaceId,
        status: WorkspaceMemberStatus.ACTIVE,
        type: WorkspaceMemberType.USER,
      },
      { lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!assignee) {
      throw new BadRequestException(
        'Assignee is unavailable in this workspace',
      );
    }
    return assignee;
  }

  private async findIssue(
    workspaceId: string,
    id: string,
    lockMode?: LockMode,
  ): Promise<Issue> {
    const issue = await this.issueRepository.findOne(
      { id, workspace: workspaceId },
      {
        populate: ['state', 'project'],
        strategy: LoadStrategy.SELECT_IN,
        lockMode,
      },
    );
    if (!issue) {
      throw new NotFoundException('Issue not found');
    }
    return issue;
  }

  private assertValidIssueRelationFilter(filter: unknown): void {
    if (!filter || typeof filter !== 'object' || Array.isArray(filter)) {
      return;
    }
    const record = filter as Record<string, unknown>;
    if (Object.hasOwn(record, 'type')) {
      this.assertFilterOperands(record.type, (value) => {
        if (typeof value !== 'string' || !ISSUE_RELATION_TYPES.has(value)) {
          throw new GraphQLBadUserInputError(
            'Invalid issue relation type filter',
          );
        }
      });
    }
    for (const branchKey of ['$and', '$or'] as const) {
      const branches = record[branchKey];
      if (Array.isArray(branches)) {
        for (const branch of branches) {
          this.assertValidIssueRelationFilter(branch);
        }
      }
    }
    this.assertValidIssueRelationFilter(record.$not);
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

  private async resolveParentIssue(
    em: EntityManager,
    workspaceId: string,
    parentId: string | null | undefined,
    currentIssueId?: string,
  ): Promise<Issue | null> {
    if (parentId == null) {
      return null;
    }
    if (currentIssueId && parentId === currentIssueId) {
      throw new BadRequestException('Issue hierarchy cannot contain cycles');
    }
    const parent = await this.issueRepository.findOne(
      {
        id: parentId,
        workspace: workspaceId,
        archivedAt: null,
        trashedAt: null,
      },
      { lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!parent) {
      throw new BadRequestException(
        'Parent issue is unavailable in this workspace',
      );
    }
    if (currentIssueId) {
      const visited = new Set<string>([currentIssueId]);
      let cursorId: string | null = parent.parent?.id ?? null;
      while (cursorId != null) {
        if (visited.has(cursorId)) {
          throw new BadRequestException(
            'Issue hierarchy cannot contain cycles',
          );
        }
        visited.add(cursorId);
        const row = await (em as SqlEntityManager).execute<{
          parent_id: string | null;
        }>(
          'select parent_id from issue where workspace_id = ? and id = ?',
          [workspaceId, cursorId],
          'get',
        );
        cursorId = row?.parent_id ?? null;
      }
    }
    return parent;
  }

  private canonicalizeIssueRelation(
    subjectIssue: Issue,
    otherIssue: Issue,
    type: CreateIssueRelationType,
  ): {
    sourceIssue: Issue;
    targetIssue: Issue;
    canonicalType: IssueRelationType;
  } {
    switch (type) {
      case CreateIssueRelationType.BLOCKS:
        return {
          sourceIssue: subjectIssue,
          targetIssue: otherIssue,
          canonicalType: IssueRelationType.BLOCKS,
        };
      case CreateIssueRelationType.BLOCKED_BY:
        return {
          sourceIssue: otherIssue,
          targetIssue: subjectIssue,
          canonicalType: IssueRelationType.BLOCKS,
        };
      case CreateIssueRelationType.RELATES_TO:
        return subjectIssue.id.toLowerCase() < otherIssue.id.toLowerCase()
          ? {
              sourceIssue: subjectIssue,
              targetIssue: otherIssue,
              canonicalType: IssueRelationType.RELATES_TO,
            }
          : {
              sourceIssue: otherIssue,
              targetIssue: subjectIssue,
              canonicalType: IssueRelationType.RELATES_TO,
            };
      case CreateIssueRelationType.DUPLICATE_OF:
        return {
          sourceIssue: subjectIssue,
          targetIssue: otherIssue,
          canonicalType: IssueRelationType.DUPLICATE_OF,
        };
    }
  }

  private async hasRelationPath(
    em: EntityManager,
    workspaceId: string,
    type: IssueRelationType,
    startIssueId: string,
    targetIssueId: string,
  ): Promise<boolean> {
    const row = await (em as SqlEntityManager).execute<{ found: number }>(
      `with recursive reachable (issue_id) as (
         select ?::uuid
         union
         select r.related_issue_id
         from issue_relation r
         inner join reachable rec on r.issue_id = rec.issue_id
         where r.workspace_id = ?
           and r.type = ?
       )
       select 1 as found
       from reachable
       where issue_id = ?::uuid
       limit 1`,
      [startIssueId, workspaceId, type, targetIssueId],
      'get',
    );
    return row?.found === 1;
  }

  private async flushSubIssueSummaryBatch(
    workspaceId: string,
    issueRequests: Map<string, SubIssueSummaryCallbacks[]>,
  ): Promise<void> {
    try {
      const summaries = await this.fetchSubIssueSummaries(workspaceId, [
        ...issueRequests.keys(),
      ]);
      for (const [issueId, callbacks] of issueRequests.entries()) {
        const summary = summaries.get(issueId) ?? {
          total: 0,
          completed: 0,
          started: 0,
          unstarted: 0,
          canceled: 0,
        };
        for (const callback of callbacks) {
          callback.resolve(summary);
        }
      }
    } catch (error) {
      for (const callbacks of issueRequests.values()) {
        for (const callback of callbacks) {
          callback.reject(error);
        }
      }
    }
  }

  private async fetchSubIssueSummaries(
    workspaceId: string,
    parentIds: readonly string[],
  ): Promise<Map<string, IssueSubIssueSummary>> {
    const map = new Map<string, IssueSubIssueSummary>();
    if (parentIds.length === 0) {
      return map;
    }
    const rows = await (this.em as SqlEntityManager).execute<
      {
        parent_id: string;
        total: number;
        completed: number;
        started: number;
        unstarted: number;
        canceled: number;
      }[]
    >(
      `select
         i.parent_id,
         count(*)::int as total,
         count(*) filter (where ws.type = 'COMPLETED')::int as completed,
         count(*) filter (where ws.type = 'STARTED')::int as started,
         count(*) filter (where ws.type in ('TRIAGE', 'BACKLOG', 'UNSTARTED'))::int as unstarted,
         count(*) filter (where ws.type in ('CANCELED', 'DUPLICATE'))::int as canceled
       from issue i
       inner join workflow_state ws
         on ws.id = i.state_id and ws.workspace_id = i.workspace_id
       where i.workspace_id = ?
         and i.parent_id = any(?::uuid[])
         and i.archived_at is null
         and i.trashed_at is null
       group by i.parent_id`,
      [workspaceId, `{${parentIds.join(',')}}`],
      'all',
    );
    for (const row of rows) {
      map.set(row.parent_id, {
        total: row.total,
        completed: row.completed,
        started: row.started,
        unstarted: row.unstarted,
        canceled: row.canceled,
      });
    }
    return map;
  }
}
