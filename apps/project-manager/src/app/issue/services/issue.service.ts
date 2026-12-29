import {
  EntityManager,
  LoadStrategy,
  LockMode,
  TransactionPropagation,
} from '@mikro-orm/core';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberRepository,
  WorkspaceMemberStatus,
  WorkspaceMemberType,
} from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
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
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';
import type { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';
import type { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import type { IssueCreateInput } from '../dtos/issue-create.input.js';
import type { IssueUpdateInput } from '../dtos/issue-update.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { IssueSuggestionRepository } from '../repositories/issue-suggestion.repository.js';
import { prepareIssueArgs } from '../utils/prepare-issue-args.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';
import { DuplicateEffectsService } from './duplicate-effects.service.js';
import { IssueEstimationService } from './issue-estimation.service.js';
import { IssueFilesService } from './issue-files.service.js';
import { IssueOrderService } from './issue-order.service.js';
import { IssueWorkflowService } from './issue-workflow.service.js';

@Injectable()
export class IssueService {
  constructor(
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly em: EntityManager,
    private readonly issueRepository: IssueRepository,
    private readonly issueSuggestionRepository: IssueSuggestionRepository,
    private readonly issueSequenceRepository: IssueSequenceRepository,
    private readonly duplicateEffectsService: DuplicateEffectsService,
    private readonly issueEstimationService: IssueEstimationService,
    private readonly issueOrderService: IssueOrderService,
    private readonly issueFilesService: IssueFilesService,
    private readonly issueLabelService: IssueLabelService,
    private readonly customFieldService: CustomFieldService,
    private readonly fileMarkdownService: FileMarkdownService,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly projectService: ProjectService,
    private readonly issueWorkflowService: IssueWorkflowService,
  ) {}

  @PreAuthorize('read', Issue)
  async listIssues(workspace: Workspace | null, args: IssueConnectionArgs) {
    const prepared = prepareIssueArgs(args);
    return await IssueConnection.find(prepared, {
      where: await this.issueWorkflowService.where(workspace, prepared),
    });
  }

  @PreAuthorize('read', Issue)
  async countIssues(workspace: Workspace | null, args: IssueCountArgs) {
    const prepared = prepareIssueArgs(args);
    return await IssueConnection.count(prepared, {
      where: await this.issueWorkflowService.where(workspace, prepared),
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
    return await IssueConnection.findByParent(project, 'issues', prepared, {
      where: {
        $and: [
          await this.issueWorkflowService.where(workspace, prepared),
          { project: { workspace: workspaceId } },
        ],
      },
    });
  }

  @PreAuthorize('read', Issue)
  async countStatusIssues(workspace: Workspace | null, status: IssueStatus) {
    const args = { includeArchived: false, includeTrashed: false };
    return await IssueConnection.countByParent(
      status,
      'issues',
      {},
      {
        where: await this.issueWorkflowService.where(workspace, args),
      },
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
    return await IssueConnection.findByParent(status, 'issues', prepared, {
      where: {
        $and: [
          await this.issueWorkflowService.where(workspace, prepared),
          { status: { workspace: workspaceId } },
        ],
      },
    });
  }

  @PreAuthorize('read', Issue)
  async listSubIssues(
    workspace: Workspace | null,
    parent: Issue,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = prepareIssueArgs(args);
    return await IssueConnection.findByParent(
      parent,
      'subIssues',
      {
        ...prepared,
        orderBy: prepared.orderBy ?? {
          field: 'subIssuePosition',
          direction: OrderDirection.ASC,
        },
      },
      {
        where: {
          $and: [
            await this.issueWorkflowService.where(workspace, prepared),
            { parent: { workspace: workspaceId } },
          ],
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
  async createIssue(workspace: Workspace | null, input: IssueCreateInput) {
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
            attachmentFileIdsToAdd: add,
            labelIdsToAdd,
            ...fields
          } = input;
          await this.cycleAssignmentService.lockSchedule(id);
          const status = await this.issueWorkflowService.resolveStatus(id, {
            statusId,
            cycleId,
          });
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
            estimate: await this.issueEstimationService.normalize(
              id,
              fields.estimate ?? null,
            ),
            ...lifecycle,
            description: content.markdown,
            workspace: id,
            status,
            cycle: await this.cycleAssignmentService.resolve(
              current,
              status.type,
              cycleId,
            ),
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
          await this.issueLabelService.applyChanges(issue, labelIdsToAdd);
          em.persist(issue);
          await this.issueFilesService.apply(current, issue, add);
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
    input: IssueUpdateInput,
  ) {
    const current = requireWorkspace(workspace);
    return await retryOnDeadlock(() =>
      this.em.transactional(
        async () => {
          // Even a title-only edit can rescale a previously stored estimate.
          await this.cycleAssignmentService.lockSchedule(current.id);
          if (
            (input.parentId !== undefined || input.statusId !== undefined) &&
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
            attachmentFileIdsToAdd: add,
            labelIdsToAdd,
            attachmentFileIdsToRemove: remove,
            labelIdsToRemove,
            ...fields
          } = input;
          const nextStatus = await this.issueWorkflowService.resolveStatus(
            current.id,
            input,
            issue,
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
          await this.issueFilesService.apply(current, issue, add, remove);
          await this.issueLabelService.applyChanges(
            issue,
            labelIdsToAdd,
            labelIdsToRemove,
          );
          await this.issueSuggestionRepository.invalidateFields(
            current.id,
            issue.id,
            input,
          );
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
          fields.estimate = await this.issueEstimationService.normalize(
            current.id,
            fields.estimate,
            issue.estimate,
          );
          this.issueRepository.assign(
            issue,
            {
              ...fields,
              ...lifecycle,
              description: content.markdown,
              status: nextStatus,
              cycle:
                cycleId !== undefined ||
                nextStatus.type !== issue.status.getEntity().type
                  ? await this.cycleAssignmentService.resolve(
                      current,
                      nextStatus.type,
                      cycleId,
                      issue,
                    )
                  : issue.cycle,
              triageSnoozedUntil: null,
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
            nextStatus.type !== IssueStatusType.DUPLICATE
          ) {
            await this.duplicateEffectsService.unlink(current.id, issue.id);
          }
          if (content.fileIds !== undefined) {
            await this.fileMarkdownService.sync(issue, content.fileIds);
          }
          return issue;
        },
        { clear: true, propagation: TransactionPropagation.REQUIRED },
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

  async findAssignee(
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
