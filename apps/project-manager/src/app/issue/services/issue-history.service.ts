import { authorize, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { Injectable, NotFoundException } from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { IssueHistoryConnection } from '../dtos/issue-history.connection.js';
import type { IssueHistoryConnectionArgs } from '../dtos/issue-history-connection.args.js';
import type { Issue } from '../entities/issue.entity.js';
import { IssueHistory } from '../entities/issue-history.entity.js';

@Injectable()
export class IssueHistoryService {
  @PreAuthorize('read', IssueHistory)
  async list(
    workspace: Workspace | null,
    issue: Issue,
    args: IssueHistoryConnectionArgs,
  ) {
    const { id } = requireWorkspace(workspace);
    if (issue.workspace.id !== id) {
      throw new NotFoundException('Issue not found');
    }
    const page = await IssueHistoryConnection.findByParent(
      issue,
      'history',
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'createdAt',
          direction: OrderDirection.DESC,
        },
      },
      { where: { workspace: id } },
    );
    for (const { node } of page.edges) {
      authorize('read', node);
    }
    return page;
  }
}
