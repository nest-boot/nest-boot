import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import { Injectable, NotFoundException } from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { ProjectHistoryConnection } from '../dtos/project-history.connection.js';
import type { ProjectHistoryConnectionArgs } from '../dtos/project-history-connection.args.js';
import type { Project } from '../entities/project.entity.js';
import { ProjectHistory } from '../entities/project-history.entity.js';

@Injectable()
export class ProjectHistoryService {
  constructor(private readonly cm: ConnectionManager) {}

  @PreAuthorize('read', ProjectHistory)
  async list(
    workspace: Workspace | null,
    project: Project,
    args: ProjectHistoryConnectionArgs,
  ) {
    const { id } = requireWorkspace(workspace);
    if (project.workspace.id !== id) {
      throw new NotFoundException('Project not found');
    }
    const page = await this.cm.find(
      ProjectHistoryConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'createdAt',
          direction: OrderDirection.DESC,
        },
      },
      { where: { workspace: id, source: project.id } },
    );
    for (const { node } of page.edges) {
      authorize('read', node);
    }
    return page;
  }
}
