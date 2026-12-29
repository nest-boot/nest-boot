import { EntityManager, LockMode } from '@mikro-orm/core';
import { authorize, type Workspace } from '@nest-boot/auth';
import {
  FileStatus,
  WorkspaceFile,
  WorkspaceFileService,
} from '@nest-boot/file';
import { BadRequestException, Injectable } from '@nestjs/common';

import { IssueAttachmentRepository } from '@/app/attachment/repositories/issue-attachment.repository.js';

import type { Issue } from '../entities/issue.entity.js';

@Injectable()
export class IssueFilesService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueAttachmentRepository: IssueAttachmentRepository,
    private readonly workspaceFileService: WorkspaceFileService,
  ) {}

  // The caller has already authorized and locked the issue. Only touch the
  // supplied links, so concurrent additions survive saving a stale draft.
  async apply(
    workspace: Workspace,
    issue: Issue,
    addIds?: string[],
    removeIds?: string[],
  ) {
    const add = new Set(addIds);
    const remove = new Set(removeIds);
    if (!add.size && !remove.size) {
      return;
    }
    authorize('read', WorkspaceFile);
    if ([...add].some((id) => remove.has(id))) {
      throw new BadRequestException('Conflicting attachment changes');
    }
    const owner = { workspace: workspace.id, issue: issue.id };
    const current = await this.issueAttachmentRepository.find({
      ...owner,
      file: { $in: [...add, ...remove] },
    });
    for (const link of current) {
      if (remove.has(link.file.id)) {
        this.em.remove(link);
      }
      add.delete(link.file.id);
    }
    if (!add.size) {
      return;
    }
    const { edges } = await this.workspaceFileService.listWorkspaceFiles(
      { first: add.size },
      { id: { $in: [...add] }, status: FileStatus.READY },
      { workspace, lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (edges.length !== add.size) {
      throw new BadRequestException('File is unavailable in this workspace');
    }
    for (const { node: file } of edges) {
      authorize('read', file);
      this.issueAttachmentRepository.create(
        { ...owner, issue, file },
        { persist: true },
      );
    }
  }
}
