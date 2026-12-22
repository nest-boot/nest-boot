import {
  EntityManager,
  type FilterQuery,
  LoadStrategy,
  LockMode,
} from '@mikro-orm/core';
import { WorkspaceMemberRepository } from '@nest-boot/auth';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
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

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { retryOnDeadlock } from '@/app/common/utils/retry-on-deadlock.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import type { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';
import type { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import type { CreateIssueInput } from '../dtos/create-issue.input.js';
import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import type { UpdateIssueInput } from '../dtos/update-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRelationType } from '../enums/issue-relation-type.enum.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { prepareIssueArgs } from '../utils/prepare-issue-args.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';
import { triageVisibility } from '../utils/triage-visibility.util.js';
import { CycleService } from './cycle.service.js';
import { IssueOrderService } from './issue-order.service.js';

@Injectable()
export class IssueService {
  constructor(
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueRelationRepository: IssueRelationRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
    private readonly issueOrderService: IssueOrderService,
    private readonly customFieldService: CustomFieldService,
    private readonly cm: ConnectionManager,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly cycleService: CycleService,
    private readonly projectService: ProjectService,
    private readonly issueStatusService: IssueStatusService,
  ) {}

  @PreAuthorize('read', Issue)
  async listIssues(workspace: Workspace | null, args: IssueConnectionArgs) {
    const prepared = prepareIssueArgs(args);
    return await this.findIssuePage(
      this.issuesWhere(workspace, prepared),
      prepared,
    );
  }

  @PreAuthorize('read', Issue)
  async countIssues(workspace: Workspace | null, args: IssueCountArgs) {
    const prepared = prepareIssueArgs(args);
    return await this.cm.count(IssueConnection, prepared, {
      where: this.issuesWhere(workspace, prepared),
    });
  }

  @PreAuthorize('read', Issue)
  async listProjectIssues(
    workspace: Workspace | null,
    project: Project,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = prepareIssueArgs(args);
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
  async listStatusIssues(
    workspace: Workspace | null,
    status: IssueStatus,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = prepareIssueArgs(args);
    return await this.findIssuePage(
      {
        $and: [
          this.issuesWhere(workspace, prepared),
          { status: { id: status.id, workspace: workspaceId } },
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
    const prepared = prepareIssueArgs(args);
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
          field: 'subIssuePosition',
          direction: OrderDirection.ASC,
        },
      },
    );
  }

  @PreAuthorize('read', Issue)
  async getIssue(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.findIssue(current.id, id);
  }

  @PreAuthorize('create', Issue)
  async createIssue(workspace: Workspace | null, input: CreateIssueInput) {
    const current = requireWorkspace(workspace);
    const { id } = current;
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async (em) => {
          const {
            statusId,
            projectId,
            cycleId,
            parentId,
            assigneeId,
            description,
            customFields,
            ...fields
          } = input;
          const status = await this.issueStatusService.resolveForCreation(
            id,
            statusId,
          );
          const project = await this.projectService.requireAssignable(
            id,
            projectId,
          );
          const content =
            description == null
              ? { markdown: description, fileIds: [] }
              : await this.fileMarkdownService.persist(description);
          const number = await this.issueSequenceRepository.nextNumber(id);
          const parent = await this.resolveParentIssue(id, parentId);
          const assignee = await this.findAssignee(id, assigneeId);
          const position =
            await this.issueOrderService.allocateInitialPosition(id);
          const subIssuePosition = parent
            ? await this.issueOrderService.allocateNextSubIssuePosition(
                id,
                parent.id,
              )
            : null;
          const actor = getAuditActor();
          const now = new Date();
          const lifecycle = resolveIssueLifecycleTimestamps(
            status.type,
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
            status,
            cycle: await this.cycleService.requireAssignable(current, cycleId),
            project,
            parent,
            subIssuePosition,
            assignee,
            number,
            position,
          });
          authorize('create', issue);
          await this.customFieldService.applyValueChanges(
            issue,
            customFields ?? [],
          );
          em.persist(issue);
          if (content.fileIds.length) {
            await this.fileMarkdownService.sync(issue, content.fileIds);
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
          if (
            input.parentId !== undefined &&
            !(await this.issueSequenceRepository.lockWorkspace(current.id))
          ) {
            throw new NotFoundException('Issue not found');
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
            statusId,
            projectId,
            cycleId,
            parentId,
            assigneeId,
            description,
            customFields,
            ...fields
          } = input;
          const nextStatus =
            statusId === undefined
              ? issue.status.getEntity()
              : await this.issueStatusService.requireInWorkspace(
                  current.id,
                  statusId,
                );
          const project =
            projectId === undefined || projectId === (issue.project?.id ?? null)
              ? issue.project
              : await this.projectService.requireAssignable(
                  current.id,
                  projectId,
                );
          const parentChanged =
            parentId !== undefined && parentId !== (issue.parent?.id ?? null);
          const resolvedParent = parentChanged
            ? await this.resolveParentIssue(current.id, parentId, issue.id)
            : undefined;
          const subIssuePosition = parentChanged
            ? resolvedParent
              ? await this.issueOrderService.allocateNextSubIssuePosition(
                  current.id,
                  resolvedParent.id,
                )
              : null
            : issue.subIssuePosition;
          const assignee =
            assigneeId === undefined ||
            assigneeId === (issue.assignee?.id ?? null)
              ? issue.assignee
              : await this.findAssignee(current.id, assigneeId);
          if (customFields?.length) {
            await this.customFieldService.applyValueChanges(
              issue,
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
            nextStatus.type,
            issue,
            now,
          );
          this.issueRepository.assign(
            issue,
            {
              ...fields,
              ...lifecycle,
              description: content.markdown,
              status: nextStatus,
              cycle:
                cycleId === undefined
                  ? issue.cycle
                  : await this.cycleService.requireAssignable(current, cycleId),
              triageSnoozedUntil:
                nextStatus.type === IssueStatusType.TRIAGE
                  ? issue.triageSnoozedUntil
                  : null,
              project,
              parent: parentChanged ? resolvedParent : issue.parent,
              subIssuePosition,
              assignee,
              lastModifiedAt: now,
              lastModifiedBy: getAuditActor(),
            },
            { ignoreUndefined: true },
          );
          if (
            statusId !== undefined &&
            nextStatus.type !== IssueStatusType.DUPLICATE &&
            nextStatus.type !== IssueStatusType.CANCELED
          ) {
            const duplicate = await this.issueRelationRepository.findOne(
              {
                workspace: current.id,
                issue: issue.id,
                type: IssueRelationType.DUPLICATE,
              },
              { fields: ['id'], lockMode: LockMode.PESSIMISTIC_WRITE },
            );
            if (duplicate) {
              em.remove(duplicate);
            }
          }
          if (content.fileIds !== undefined) {
            await this.fileMarkdownService.sync(issue, content.fileIds);
          }
          return issue;
        },
        { clear: true },
      ),
    );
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

  private issuesWhere(
    workspace: Workspace | null,
    args: IssueCountArgs,
  ): FilterQuery<Issue> {
    const { id } = requireWorkspace(workspace);
    return {
      $and: [
        { workspace: id },
        args.triage
          ? triageVisibility(args.triage)
          : trashVisibility(args.includeTrashed, args.includeArchived),
      ],
    };
  }

  private async findIssuePage(
    where: FilterQuery<Issue>,
    args: IssueConnectionArgs,
  ) {
    return await this.cm.find(IssueConnection, args, {
      where,
      populate: ['status', 'project'],
    });
  }

  private async findIssue(
    workspaceId: string,
    id: string,
    lockMode?: LockMode,
  ): Promise<Issue> {
    const issue = await this.issueRepository.findOne(
      { id, workspace: workspaceId },
      {
        populate: ['status', 'project'],
        strategy: LoadStrategy.SELECT_IN,
        lockMode,
      },
    );
    if (!issue) {
      throw new NotFoundException('Issue not found');
    }
    return issue;
  }

  private async resolveParentIssue(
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
    if (
      currentIssueId &&
      parent.parent?.id != null &&
      (await this.issueRepository.hasAncestorPath(
        workspaceId,
        parent.parent.id,
        currentIssueId,
      ))
    ) {
      throw new BadRequestException('Issue hierarchy cannot contain cycles');
    }
    return parent;
  }

  private async findAssignee(
    workspaceId: string,
    id?: string | null,
  ): Promise<WorkspaceMember | null> {
    if (id == null) {
      return null;
    }
    const assignee = await this.workspaceMemberRepository.findOne(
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
}
