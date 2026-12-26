import { EntityManager, LockMode } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  FileStatus,
  WorkspaceFile,
  WorkspaceFileService,
} from '@nest-boot/file';
import { OrderDirection } from '@nest-boot/graphql-connection';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { getAuditActor } from '@/app/common/utils/get-audit-actor.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';
import { Project } from '@/app/project/entities/project.entity.js';
import { ProjectService } from '@/app/project/services/project.service.js';

import { IssueAttachmentConnection } from '../dtos/issue-attachment.connection.js';
import type { IssueAttachmentConnectionArgs } from '../dtos/issue-attachment-connection.args.js';
import type { IssueAttachmentCreateInput } from '../dtos/issue-attachment-create.input.js';
import { ProjectAttachmentConnection } from '../dtos/project-attachment.connection.js';
import type { ProjectAttachmentConnectionArgs } from '../dtos/project-attachment-connection.args.js';
import type { ProjectAttachmentCreateInput } from '../dtos/project-attachment-create.input.js';
import type { Attachment } from '../entities/attachment.entity.js';
import { IssueAttachmentRepository } from '../repositories/issue-attachment.repository.js';
import { ProjectAttachmentRepository } from '../repositories/project-attachment.repository.js';

const newestFirst = {
  field: 'createdAt',
  direction: OrderDirection.DESC,
} as const;

@Injectable()
export class AttachmentService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueAttachmentRepository: IssueAttachmentRepository,
    private readonly projectAttachmentRepository: ProjectAttachmentRepository,
    private readonly issueService: IssueService,
    private readonly projectService: ProjectService,
    private readonly workspaceFileService: WorkspaceFileService,
  ) {}

  @PreAuthorize('read', WorkspaceFile)
  async getFile(attachment: Attachment) {
    const file = await attachment.file.loadOrFail({
      dataloader: true,
      refresh: true,
    });
    if (file.status !== FileStatus.READY) {
      throw new NotFoundException('File not found');
    }
    authorize('read', file);
    return file;
  }

  @PreAuthorize('read', WorkspaceFile)
  async listIssueAttachments(
    workspace: Workspace | null,
    issue: Issue,
    args: IssueAttachmentConnectionArgs,
  ) {
    const current = requireWorkspace(workspace);
    authorize('read', issue);
    return await IssueAttachmentConnection.findByParent(
      issue,
      'attachments',
      { ...args, orderBy: args.orderBy ?? newestFirst },
      {
        where: {
          workspace: current.id,
          file: { status: FileStatus.READY },
        },
      },
    );
  }

  @PreAuthorize('read', WorkspaceFile)
  async listProjectAttachments(
    workspace: Workspace | null,
    project: Project,
    args: ProjectAttachmentConnectionArgs,
  ) {
    const current = requireWorkspace(workspace);
    authorize('read', project);
    return await ProjectAttachmentConnection.findByParent(
      project,
      'attachments',
      { ...args, orderBy: args.orderBy ?? newestFirst },
      {
        where: {
          workspace: current.id,
          file: { status: FileStatus.READY },
        },
      },
    );
  }

  @PreAuthorize('update', Issue)
  async createIssueAttachment(
    workspace: Workspace | null,
    input: IssueAttachmentCreateInput,
  ) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(
      async (em) => {
        const issue = await this.requireWritableIssue(
          current.id,
          input.issueId,
        );
        const file = await this.requireFile(current, input.fileId);
        const link = { workspace: current.id, issue, file };
        const existing = await this.issueAttachmentRepository.findOne(link);
        if (existing) {
          return existing;
        }
        const attachment = this.issueAttachmentRepository.create(link);
        this.touch(issue);
        em.persist(attachment);
        return attachment;
      },
      { clear: true },
    );
  }

  @PreAuthorize('update', Project)
  async createProjectAttachment(
    workspace: Workspace | null,
    input: ProjectAttachmentCreateInput,
  ) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(
      async (em) => {
        const project = await this.projectService.requireWritableProject(
          current.id,
          input.projectId,
        );
        const file = await this.requireFile(current, input.fileId);
        const link = { workspace: current.id, project, file };
        const existing = await this.projectAttachmentRepository.findOne(link);
        if (existing) {
          return existing;
        }
        const attachment = this.projectAttachmentRepository.create(link);
        this.touch(project);
        em.persist(attachment);
        return attachment;
      },
      { clear: true },
    );
  }

  @PreAuthorize('update', Issue)
  async deleteIssueAttachment(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(
      async (em) => {
        const where = { workspace: current.id, id };
        const attachment = await this.issueAttachmentRepository.findOne(where);
        if (!attachment) {
          throw new NotFoundException('Issue attachment not found');
        }
        const issue = await this.requireWritableIssue(
          current.id,
          attachment.issue.id,
        );
        // Lock the owner first, then check whether another request removed this link.
        const link = await this.issueAttachmentRepository.findOne(
          { ...where, issue: issue.id },
          { lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        if (link) {
          em.remove(link);
          this.touch(issue);
        }
        return attachment.id;
      },
      { clear: true },
    );
  }

  @PreAuthorize('update', Project)
  async deleteProjectAttachment(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(
      async (em) => {
        const where = { workspace: current.id, id };
        const attachment =
          await this.projectAttachmentRepository.findOne(where);
        if (!attachment) {
          throw new NotFoundException('Project attachment not found');
        }
        const project = await this.projectService.requireWritableProject(
          current.id,
          attachment.project.id,
        );
        // Lock the owner first, then check whether another request removed this link.
        const link = await this.projectAttachmentRepository.findOne(
          { ...where, project: project.id },
          { lockMode: LockMode.PESSIMISTIC_WRITE },
        );
        if (link) {
          em.remove(link);
          this.touch(project);
        }
        return attachment.id;
      },
      { clear: true },
    );
  }

  private async requireWritableIssue(workspaceId: string, id: string) {
    const issue = await this.issueService.requireWritableIssue(workspaceId, id);
    authorize('update', issue);
    return issue;
  }

  private async requireFile(workspace: Workspace, id: string) {
    const { edges } = await this.workspaceFileService.listWorkspaceFiles(
      { first: 1 },
      { id, status: FileStatus.READY },
      { workspace, lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!edges.length) {
      throw new BadRequestException('File is unavailable in this workspace');
    }
    return edges[0].node;
  }

  private touch(owner: Issue | Project) {
    owner.lastModifiedAt = new Date();
    owner.lastModifiedBy = getAuditActor();
  }
}
