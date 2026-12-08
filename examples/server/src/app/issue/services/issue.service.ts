import {
  EntityManager,
  type FilterQuery,
  LoadStrategy,
  LockMode,
} from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/sql';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { CustomFieldService } from '@nest-boot/custom-field';
import { replaceFileReferences } from '@nest-boot/file';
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
import { trashCutoff } from '@/app/common/utils/trash-cutoff.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import type { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';
import type { WorkflowState } from '@/app/workflow-state/entities/workflow-state.entity.js';
import { WorkflowStateService } from '@/app/workflow-state/services/workflow-state.service.js';

import type { CreateIssueInput } from '../dtos/create-issue.input.js';
import { IssueConnection } from '../dtos/issue.connection.js';
import type { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import type { MoveIssueInput } from '../dtos/move-issue.input.js';
import type { UpdateIssueInput } from '../dtos/update-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { IssueRelationRepository } from '../repositories/issue-relation.repository.js';
import { IssueSequenceRepository } from '../repositories/issue-sequence.repository.js';
import { findIssueAssignee } from '../utils/find-issue-assignee.util.js';
import { generateInitialIssuePosition } from '../utils/generate-initial-issue-position.util.js';
import { generateNextSubIssuePosition } from '../utils/generate-next-sub-issue-position.util.js';
import { moveIssuePosition } from '../utils/move-issue-position.util.js';
import { moveSubIssuePosition } from '../utils/move-sub-issue-position.util.js';
import { prepareIssueArgs } from '../utils/prepare-issue-args.util.js';
import { resolveIssueLifecycleTimestamps } from '../utils/resolve-issue-lifecycle-timestamps.util.js';
import { resolveParentIssue } from '../utils/resolve-parent-issue.util.js';
import { updateIssueRecord } from '../utils/update-issue-record.util.js';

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

  private issuesWhere(
    workspace: Workspace | null,
    args: IssueCountArgs,
  ): FilterQuery<Issue> {
    const { id } = requireWorkspace(workspace);
    return {
      $and: [
        { workspace: id },
        trashVisibility(args.includeTrashed, args.includeArchived),
      ],
    };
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
  async listStateIssues(
    workspace: Workspace | null,
    state: WorkflowState,
    args: IssueConnectionArgs,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const prepared = prepareIssueArgs(args);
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
          const number = await this.issueSequenceRepository.nextNumber(id);
          const parent = await resolveParentIssue(
            em,
            this.issueRepository,
            id,
            parentId,
          );
          const assignee = await findIssueAssignee(em, id, assigneeId);
          const first = await this.issueRepository.findOne(
            { workspace: id },
            { fields: ['position'], orderBy: { position: 'asc' } },
          );
          const position = generateInitialIssuePosition(first?.position);
          const subIssuePosition = parent
            ? await generateNextSubIssuePosition(
                this.issueRepository,
                id,
                parent.id,
              )
            : null;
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
            subIssuePosition,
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
          if (input.parentId !== undefined) {
            await this.lockWorkspaceIssueGraph(current.id);
          }
          const issue = await this.findIssue(
            current.id,
            id,
            LockMode.PESSIMISTIC_WRITE,
          );
          authorize('update', issue);
          return await updateIssueRecord(
            {
              em,
              issueRepository: this.issueRepository,
              issueRelationRepository: this.issueRelationRepository,
              customFieldService: this.customFieldService,
              fileMarkdownService: this.fileMarkdownService,
              projectService: this.projectService,
              workflowStateService: this.workflowStateService,
            },
            current.id,
            issue,
            input,
          );
        },
        { clear: true },
      ),
    );
  }

  @PreAuthorize('update', Issue)
  async moveIssue(
    workspace: Workspace | null,
    id: string,
    input: MoveIssueInput,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const anchorId = input.beforeId ?? input.afterId;
    if (
      !anchorId ||
      (input.beforeId != null && input.afterId != null) ||
      anchorId === id
    ) {
      throw new BadRequestException('Provide one other issue as a move anchor');
    }
    return await this.em.transactional(async () => {
      await this.lockWorkspaceIssueGraph(workspaceId);
      const issue = await this.findIssue(
        workspaceId,
        id,
        LockMode.PESSIMISTIC_WRITE,
      );
      return await moveIssuePosition(
        this.issueRepository,
        workspaceId,
        issue,
        input,
      );
    });
  }

  @PreAuthorize('update', Issue)
  async moveSubIssue(
    workspace: Workspace | null,
    id: string,
    input: MoveIssueInput,
  ) {
    const { id: workspaceId } = requireWorkspace(workspace);
    const anchorId = input.beforeId ?? input.afterId;
    if (
      !anchorId ||
      (input.beforeId != null && input.afterId != null) ||
      anchorId === id
    ) {
      throw new BadRequestException(
        'Provide one sibling sub-issue as a move anchor',
      );
    }
    return await retryOnDeadlock(() =>
      this.em.transactional(async () => {
        await this.lockWorkspaceIssueGraph(workspaceId);
        const issue = await this.findIssue(
          workspaceId,
          id,
          LockMode.PESSIMISTIC_WRITE,
        );
        authorize('update', issue);
        return await moveSubIssuePosition(
          this.issueRepository,
          workspaceId,
          issue,
          input,
        );
      }),
    );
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
        await (em as SqlEntityManager).execute(
          'update issue set parent_id = null, sub_issue_position = null where workspace_id = ? and parent_id = ?',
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
        'update issue set parent_id = null, sub_issue_position = null where parent_id = any(?::uuid[])',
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

  private async lockWorkspaceIssueGraph(workspaceId: string): Promise<void> {
    const sequence = await this.issueSequenceRepository.findOne(
      { workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!sequence) {
      throw new NotFoundException('Issue not found');
    }
  }
}
