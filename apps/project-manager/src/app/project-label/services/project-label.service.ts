import { EntityManager } from '@mikro-orm/core';
import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { Injectable } from '@nestjs/common';

import { LabelCatalogService } from '@/app/common/services/label-catalog.service.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import type { Project } from '@/app/project/entities/project.entity.js';

import { ProjectLabelConnection } from '../dtos/project-label.connection.js';
import type { ProjectLabelConnectionArgs } from '../dtos/project-label-connection.args.js';
import type { ProjectLabelCreateInput } from '../dtos/project-label-create.input.js';
import type { ProjectLabelUpdateInput } from '../dtos/project-label-update.input.js';
import { ProjectLabel } from '../entities/project-label.entity.js';
import { ProjectLabelRepository } from '../repositories/project-label.repository.js';

@Injectable()
export class ProjectLabelService extends LabelCatalogService {
  constructor(
    em: EntityManager,
    private readonly projectLabelRepository: ProjectLabelRepository,
  ) {
    super(em, projectLabelRepository, () => {
      authorize('update', ProjectLabel);
    });
  }

  @PreAuthorize('read', ProjectLabel)
  async assignedIds(workspace: Workspace | null, project: Project) {
    requireWorkspace(workspace, project);
    const labels = await project.labels.loadItems({
      dataloader: true,
      ref: true,
    });
    return labels.map((label) => label.id);
  }

  @PreAuthorize('read', ProjectLabel)
  async list(
    workspace: Workspace | null,
    args: ProjectLabelConnectionArgs,
    project?: Project,
    parentId?: string,
  ) {
    const { id } = requireWorkspace(workspace, project);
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
        ...(project || !args.activeOnly
          ? {}
          : {
              retiredAt: null,
              $or: [{ parent: null }, { parent: { retiredAt: null } }],
            }),
      },
    };
    return project
      ? await ProjectLabelConnection.findByParent(
          project,
          'labels',
          pageArgs,
          options,
        )
      : await ProjectLabelConnection.find(pageArgs, options);
  }

  @PreAuthorize('read', ProjectLabel)
  async get(workspace: Workspace | null, id: string) {
    const current = requireWorkspace(workspace);
    return await this.projectLabelRepository.findOne({
      id,
      workspace: current.id,
    });
  }

  @PreAuthorize('create', ProjectLabel)
  async create(
    workspace: Workspace | null,
    input: ProjectLabelCreateInput,
  ): Promise<ProjectLabel> {
    return await this.createInCatalog(workspace, input);
  }

  @PreAuthorize('update', ProjectLabel)
  async update(
    workspace: Workspace | null,
    id: string,
    input: ProjectLabelUpdateInput,
  ): Promise<ProjectLabel> {
    return await this.updateInCatalog(workspace, id, input);
  }

  @PreAuthorize('update', ProjectLabel)
  async move(
    workspace: Workspace | null,
    ids: string[],
    parentId: string | null,
  ) {
    return await this.moveInCatalog(workspace, ids, parentId);
  }

  @PreAuthorize('delete', ProjectLabel)
  async delete(workspace: Workspace | null, id: string, dissolve = false) {
    return await this.deleteInCatalog(workspace, id, dissolve);
  }

  async applyChanges(
    owner: Project,
    add: string[] = [],
    remove: string[] = [],
  ) {
    if (!add.length && !remove.length) {
      return;
    }
    authorize('read', ProjectLabel);
    await this.applyChangesInCatalog(owner, add, remove);
  }
}
