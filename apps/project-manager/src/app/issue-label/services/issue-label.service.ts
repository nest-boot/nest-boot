import { EntityManager } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { Injectable } from '@nestjs/common';

import { LabelCatalogService } from '@/app/common/services/label-catalog.service.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import type { Issue } from '@/app/issue/entities/issue.entity.js';

import { IssueLabelConnection } from '../dtos/issue-label.connection.js';
import type { IssueLabelConnectionArgs } from '../dtos/issue-label-connection.args.js';
import type { IssueLabelCreateInput } from '../dtos/issue-label-create.input.js';
import type { IssueLabelUpdateInput } from '../dtos/issue-label-update.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelRepository } from '../repositories/issue-label.repository.js';

@Injectable()
export class IssueLabelService extends LabelCatalogService {
  constructor(
    em: EntityManager,
    private readonly issueLabelRepository: IssueLabelRepository,
  ) {
    super(em, issueLabelRepository, () => {
      authorize('update', IssueLabel);
    });
  }

  @PreAuthorize('read', IssueLabel)
  async assignedIds(workspace: Workspace | null, issue: Issue) {
    requireWorkspace(workspace, issue);
    const labels = await issue.labels.loadItems({
      dataloader: true,
      ref: true,
    });
    return labels.map((label) => label.id);
  }

  @PreAuthorize('read', IssueLabel)
  async list(
    workspace: Workspace | null,
    args: IssueLabelConnectionArgs,
    issue?: Issue,
    parentId?: string,
  ) {
    const { id } = requireWorkspace(workspace, issue);
    const pageArgs = {
      ...args,
      orderBy: args.orderBy ?? {
        field: 'name' as const,
        direction: OrderDirection.ASC,
      },
    };
    const options = {
      where: {
        workspace: id,
        ...(parentId ? { parent: parentId } : {}),
        ...(issue || !args.activeOnly
          ? {}
          : {
              retiredAt: null,
              $or: [{ parent: null }, { parent: { retiredAt: null } }],
            }),
      },
    };
    return issue
      ? await IssueLabelConnection.findByParent(
          issue,
          'labels',
          pageArgs,
          options,
        )
      : await IssueLabelConnection.find(pageArgs, options);
  }

  @PreAuthorize('read', IssueLabel)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.issueLabelRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  @PreAuthorize('create', IssueLabel)
  async create(
    workspace: Workspace | null,
    input: IssueLabelCreateInput,
  ): Promise<IssueLabel> {
    return await this.createInCatalog(workspace, input);
  }

  @PreAuthorize('update', IssueLabel)
  async update(
    workspace: Workspace | null,
    id: string,
    input: IssueLabelUpdateInput,
  ): Promise<IssueLabel> {
    return await this.updateInCatalog(workspace, id, input);
  }

  @PreAuthorize('update', IssueLabel)
  async move(
    workspace: Workspace | null,
    ids: string[],
    parentId: string | null,
  ) {
    return await this.moveInCatalog(workspace, ids, parentId);
  }

  @PreAuthorize('delete', IssueLabel)
  async delete(workspace: Workspace | null, id: string, dissolve = false) {
    return await this.deleteInCatalog(workspace, id, dissolve);
  }

  @PreAuthorize('read', IssueLabel)
  async lockForSuggestions(workspace: Workspace) {
    await this.issueLabelRepository.lockCatalog(workspace.id, true);
  }

  async applyChanges(owner: Issue, add: string[] = [], remove: string[] = []) {
    if (!add.length && !remove.length) {
      return;
    }
    authorize('read', IssueLabel);
    await this.applyChangesInCatalog(owner, add, remove);
  }
}
